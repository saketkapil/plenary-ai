"""
backend/services/agents/graph.py

Phase 4 — LangGraph workflow definition.

Graph topology
--------------

                    ┌──────────────┐
                    │   START      │
                    └──────┬───────┘
                           │
                    ┌──────▼───────┐
                    │  supervisor  │  classify intent, choose agents
                    └──────┬───────┘
                           │  conditional_edge → route()
              ┌────────────┼────────────────────────────┐
              │            │                            │
     ┌────────▼───┐  ┌─────▼──────┐  ┌────────────┐  ┌▼──────────┐
     │ summarizer │  │action_item │  │  decision  │  │   risk    │
     └────────────┘  └────────────┘  └────────────┘  └──────────-┘
              │            │                            │
              └────────────┼────────────────────────────┘
                           │  (all analytical agents join here)
                    ┌──────▼───────┐
                    │  qa_node     │  only when "qa" in caps (has its own
                    │  (optional)  │  retrieval — runs after supervisor)
                    └──────┬───────┘
                           │
                    ┌──────▼───────┐
                    │  follow_up   │  only when "follow_up" in caps
                    │  (optional)  │  consumes upstream outputs
                    └──────┬───────┘
                           │
                    ┌──────▼───────┐
                    │    merge     │  assemble MeetingIntelligenceResult
                    └──────┬───────┘
                           │
                    ┌──────▼───────┐
                    │    END       │
                    └──────────────┘

Parallelism
-----------
LangGraph runs nodes with no shared edges in parallel automatically.
summarizer, action_item, decision, risk all write to independent state
keys → they are sent concurrently via Send() fan-out.
qa and follow_up run sequentially after the analytical agents because
follow_up consumes their outputs and qa has its own retrieval step.

Retry semantics
---------------
The supervisor itself retries internally (see supervisor.py).
Individual agent nodes use parse_with_retry() from _base.py.
If a node writes an AgentError to state["errors"] the graph still
continues — the merge node marks the result as partial.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Sequence

from langgraph.graph import END, START, StateGraph
from langgraph.types import Send

from backend.services.agents.action_item import action_item_node
from backend.services.agents.decision import decision_node
from backend.services.agents.follow_up import follow_up_node
from backend.services.agents.qa import qa_node
from backend.services.agents.risk import risk_node
from backend.services.agents.schemas import (
    AgentCapability,
    MeetingIntelligenceResult,
)
from backend.services.agents.state import MeetingAgentState
from backend.services.agents.summarizer import summarizer_node
from backend.services.agents.supervisor import supervisor_node

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Node wrappers (ensure every node returns a plain dict patch)
# ---------------------------------------------------------------------------

def _supervisor(state: MeetingAgentState) -> Dict[str, Any]:
    return supervisor_node(state)


def _summarizer(state: MeetingAgentState) -> Dict[str, Any]:
    return summarizer_node(state)


def _action_item(state: MeetingAgentState) -> Dict[str, Any]:
    return action_item_node(state)


def _decision(state: MeetingAgentState) -> Dict[str, Any]:
    return decision_node(state)


def _risk(state: MeetingAgentState) -> Dict[str, Any]:
    return risk_node(state)


def _qa(state: MeetingAgentState) -> Dict[str, Any]:
    return qa_node(state)


def _follow_up(state: MeetingAgentState) -> Dict[str, Any]:
    return follow_up_node(state)


def _merge(state: MeetingAgentState) -> Dict[str, Any]:
    """
    Aggregate all agent outputs into the final MeetingIntelligenceResult
    and set state["finished"] = True.
    """
    errors   = state.get("errors", [])
    sup_out  = state.get("supervisor_output")
    caps_run = sup_out.capabilities if sup_out else []

    result = MeetingIntelligenceResult(
        meeting_id      = state.get("meeting_id", 0),
        summary         = state.get("summarizer_output"),
        action_items    = state.get("action_item_output"),
        decisions       = state.get("decision_output"),
        risks           = state.get("risk_output"),
        qa              = state.get("qa_output"),
        follow_up       = state.get("follow_up_output"),
        capabilities_run= list(caps_run),
        errors          = errors,
        partial         = len(errors) > 0,
    )

    logger.info(
        "Merge: meeting_id=%d  caps=%s  errors=%d  partial=%s",
        result.meeting_id,
        [c.value for c in caps_run],
        len(errors),
        result.partial,
    )

    return {
        "finished":     True,
        "final_result": result,
        "errors":       errors,
    }


# ---------------------------------------------------------------------------
# Routing logic
# ---------------------------------------------------------------------------

_ANALYTICAL_CAPS = {
    AgentCapability.SUMMARIZER,
    AgentCapability.ACTION_ITEM,
    AgentCapability.DECISION,
    AgentCapability.RISK,
}

_CAP_TO_NODE: Dict[AgentCapability, str] = {
    AgentCapability.SUMMARIZER:  "summarizer",
    AgentCapability.ACTION_ITEM: "action_item",
    AgentCapability.DECISION:    "decision",
    AgentCapability.RISK:        "risk",
}


def _route_after_supervisor(
    state: MeetingAgentState,
) -> List[Send] | str:
    """
    Conditional edge fired after the supervisor node.

    - Fans out to every requested analytical agent via Send().
    - QA and follow_up are NOT sent here — they run in later edges.
    - If no analytical agent is needed, go straight to 'qa_gate'.
    """
    sup = state.get("supervisor_output")
    if not sup:
        # Supervisor failed entirely — skip to merge
        return "merge"

    caps = set(sup.capabilities)
    analytical_needed = [c for c in _ANALYTICAL_CAPS if c in caps]

    if not analytical_needed:
        # No analytical work, go to qa_gate or follow_up_gate
        return "qa_gate"

    # Fan-out: one Send per analytical agent (runs in parallel)
    return [Send(_CAP_TO_NODE[c], state) for c in analytical_needed]


def _qa_gate(state: MeetingAgentState) -> str:
    """Route to qa node or skip to follow_up_gate."""
    sup  = state.get("supervisor_output")
    caps = set(sup.capabilities) if sup else set()
    return "qa" if AgentCapability.QA in caps else "follow_up_gate"


def _follow_up_gate(state: MeetingAgentState) -> str:
    """Route to follow_up node or skip to merge."""
    sup  = state.get("supervisor_output")
    caps = set(sup.capabilities) if sup else set()
    return "follow_up" if AgentCapability.FOLLOW_UP in caps else "merge"


# ---------------------------------------------------------------------------
# Graph construction
# ---------------------------------------------------------------------------

def build_graph() -> StateGraph:
    """
    Construct and compile the LangGraph StateGraph.

    Returns a compiled graph ready for .invoke() / .stream().
    """
    g = StateGraph(MeetingAgentState)

    # ── Register nodes ────────────────────────────────────────────────
    g.add_node("supervisor",   _supervisor)
    g.add_node("summarizer",   _summarizer)
    g.add_node("action_item",  _action_item)
    g.add_node("decision",     _decision)
    g.add_node("risk",         _risk)
    g.add_node("qa",           _qa)
    g.add_node("follow_up",    _follow_up)
    g.add_node("merge",        _merge)

    # Gate nodes (no-op passthrough nodes used as join points)
    g.add_node("qa_gate",         lambda s: {})
    g.add_node("follow_up_gate",  lambda s: {})

    # ── Entry ─────────────────────────────────────────────────────────
    g.add_edge(START, "supervisor")

    # ── Fan-out after supervisor ──────────────────────────────────────
    g.add_conditional_edges(
        "supervisor",
        _route_after_supervisor,
        {
            "merge":         "merge",
            "qa_gate":       "qa_gate",
            # Fan-out targets (Send destinations)
            "summarizer":    "summarizer",
            "action_item":   "action_item",
            "decision":      "decision",
            "risk":          "risk",
        },
    )

    # ── Fan-in: all analytical agents → qa_gate ───────────────────────
    for analytical_node in ("summarizer", "action_item", "decision", "risk"):
        g.add_edge(analytical_node, "qa_gate")

    # ── QA gate → qa or follow_up_gate ───────────────────────────────
    g.add_conditional_edges(
        "qa_gate",
        _qa_gate,
        {"qa": "qa", "follow_up_gate": "follow_up_gate"},
    )
    g.add_edge("qa", "follow_up_gate")

    # ── Follow-up gate → follow_up or merge ──────────────────────────
    g.add_conditional_edges(
        "follow_up_gate",
        _follow_up_gate,
        {"follow_up": "follow_up", "merge": "merge"},
    )
    g.add_edge("follow_up", "merge")

    # ── Merge → END ──────────────────────────────────────────────────
    g.add_edge("merge", END)

    return g.compile()


# ---------------------------------------------------------------------------
# Module-level compiled graph (import this)
# ---------------------------------------------------------------------------
meeting_graph = build_graph()
