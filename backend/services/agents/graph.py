"""
backend/services/agents/graph.py

Phase 4 / Phase 5 — LangGraph workflow definition.

Graph topology (Phase 5)
------------------------

                    ┌──────────────┐
                    │   START      │
                    └──────┬───────┘
                           │
                    ┌──────▼───────┐
                    │  supervisor  │  classify intent, choose agents
                    └──────┬───────┘
                           │  conditional_edge → _route_after_supervisor()
              ┌────────────┼────────────────────────────┐
              │            │                            │
     ┌────────▼───┐  ┌─────▼──────┐  ┌────────────┐  ┌▼──────────┐
     │ summarizer │  │action_item │  │  decision  │  │   risk    │
     └────────────┘  └────────────┘  └────────────┘  └──────────-┘
              │            │                            │
              └────────────┼────────────────────────────┘
                           │  (fan-in)
                    ┌──────▼───────┐
                    │  qa_gate     │  passthrough join
                    └──────┬───────┘
                           │  conditional_edge → _qa_gate()
                    ┌──────▼───────┐
                    │  qa (opt)    │
                    └──────┬───────┘
                           │
                    ┌──────▼──────────────┐
                    │ post_analytical_gate │  fan-out to follow_up / insights
                    └──────┬──────────────┘
                           │  conditional_edge → _post_analytical_route()
                  ┌────────┴────────┐
          ┌───────▼──────┐  ┌───────▼──────┐
          │  follow_up   │  │  insights    │  (Phase 5.4)
          │  (opt)       │  │  (opt)       │
          └───────┬──────┘  └───────┬──────┘
                  └────────┬────────┘
                    ┌──────▼───────┐
                    │    merge     │  assemble MeetingIntelligenceResult
                    └──────┬───────┘
                           │
                    ┌──────▼───────┐
                    │    END       │
                    └──────────────┘

Phase 5 changes
---------------
- Added `insights` node (AgentCapability.INSIGHTS).
- Replaced the old `follow_up_gate` with `post_analytical_gate` which
  can fan-out to both follow_up AND insights in parallel via Send().
- merge node now also picks up state["insights_output"].
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List

from langgraph.graph import END, START, StateGraph
from langgraph.types import Send

from backend.services.agents.action_item import action_item_node
from backend.services.agents.decision import decision_node
from backend.services.agents.follow_up import follow_up_node
from backend.services.agents.insights import insights_node
from backend.services.agents.qa import qa_node
from backend.services.agents.recommendations import recommendations_node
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
# Node wrappers
# ---------------------------------------------------------------------------

def _supervisor(state: MeetingAgentState)        -> Dict[str, Any]: return supervisor_node(state)
def _summarizer(state: MeetingAgentState)        -> Dict[str, Any]: return summarizer_node(state)
def _action_item(state: MeetingAgentState)       -> Dict[str, Any]: return action_item_node(state)
def _decision(state: MeetingAgentState)          -> Dict[str, Any]: return decision_node(state)
def _risk(state: MeetingAgentState)              -> Dict[str, Any]: return risk_node(state)
def _qa(state: MeetingAgentState)                -> Dict[str, Any]: return qa_node(state)
def _follow_up(state: MeetingAgentState)         -> Dict[str, Any]: return follow_up_node(state)
def _insights(state: MeetingAgentState)          -> Dict[str, Any]: return insights_node(state)
def _recommendations(state: MeetingAgentState)   -> Dict[str, Any]: return recommendations_node(state)


def _merge(state: MeetingAgentState) -> Dict[str, Any]:
    """Aggregate all agent outputs into MeetingIntelligenceResult."""
    errors   = state.get("errors", [])
    sup_out  = state.get("supervisor_output")
    caps_run = sup_out.capabilities if sup_out else []

    result = MeetingIntelligenceResult(
        meeting_id       = state.get("meeting_id", 0),
        summary          = state.get("summarizer_output"),
        action_items     = state.get("action_item_output"),
        decisions        = state.get("decision_output"),
        risks            = state.get("risk_output"),
        qa               = state.get("qa_output"),
        follow_up        = state.get("follow_up_output"),
        insights         = state.get("insights_output"),           # Phase 5.4
        recommendations  = state.get("recommendations_output"),    # Phase 5.5
        capabilities_run = list(caps_run),
        errors           = errors,
        partial          = len(errors) > 0,
    )

    logger.info(
        "Merge: meeting_id=%d  caps=%s  errors=%d  partial=%s",
        result.meeting_id,
        [c.value for c in caps_run],
        len(errors),
        result.partial,
    )
    return {"finished": True, "final_result": result, "errors": errors}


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


def _route_after_supervisor(state: MeetingAgentState) -> List[Send] | str:
    """Fan-out to analytical agents or skip to qa_gate."""
    sup = state.get("supervisor_output")
    if not sup:
        return "merge"

    caps = set(sup.capabilities)
    analytical_needed = [c for c in _ANALYTICAL_CAPS if c in caps]

    if not analytical_needed:
        return "qa_gate"

    return [Send(_CAP_TO_NODE[c], state) for c in analytical_needed]


def _qa_gate(state: MeetingAgentState) -> str:
    sup  = state.get("supervisor_output")
    caps = set(sup.capabilities) if sup else set()
    return "qa" if AgentCapability.QA in caps else "post_analytical_gate"


def _post_analytical_route(state: MeetingAgentState) -> List[Send] | str:
    """
    Fan-out gate after QA (or directly after analytical agents if no QA).
    Sends to follow_up, insights, and/or recommendations in parallel.
    Falls through to merge if none are requested.
    """
    sup  = state.get("supervisor_output")
    caps = set(sup.capabilities) if sup else set()

    targets = []
    if AgentCapability.FOLLOW_UP        in caps:
        targets.append(Send("follow_up",       state))
    if AgentCapability.INSIGHTS         in caps:
        targets.append(Send("insights",        state))
    if AgentCapability.RECOMMENDATIONS  in caps:
        targets.append(Send("recommendations", state))

    if targets:
        return targets
    return "merge"


# ---------------------------------------------------------------------------
# Graph construction
# ---------------------------------------------------------------------------

def build_graph() -> StateGraph:
    """Construct and compile the LangGraph StateGraph."""
    g = StateGraph(MeetingAgentState)

    # ── Register nodes ────────────────────────────────────────────────
    g.add_node("supervisor",           _supervisor)
    g.add_node("summarizer",           _summarizer)
    g.add_node("action_item",          _action_item)
    g.add_node("decision",             _decision)
    g.add_node("risk",                 _risk)
    g.add_node("qa",                   _qa)
    g.add_node("follow_up",            _follow_up)
    g.add_node("insights",             _insights)          # Phase 5.4
    g.add_node("recommendations",      _recommendations)   # Phase 5.5
    g.add_node("merge",                _merge)

    # Gate / join nodes (no-op passthrough)
    g.add_node("qa_gate",              lambda s: {})
    g.add_node("post_analytical_gate", lambda s: {})

    # ── Entry ─────────────────────────────────────────────────────────
    g.add_edge(START, "supervisor")

    # ── Fan-out after supervisor → analytical agents ──────────────────
    g.add_conditional_edges(
        "supervisor",
        _route_after_supervisor,
        {
            "merge":         "merge",
            "qa_gate":       "qa_gate",
            "summarizer":    "summarizer",
            "action_item":   "action_item",
            "decision":      "decision",
            "risk":          "risk",
        },
    )

    # ── Fan-in: all analytical agents → qa_gate ───────────────────────
    for node in ("summarizer", "action_item", "decision", "risk"):
        g.add_edge(node, "qa_gate")

    # ── QA gate → qa or post_analytical_gate ─────────────────────────
    g.add_conditional_edges(
        "qa_gate",
        _qa_gate,
        {"qa": "qa", "post_analytical_gate": "post_analytical_gate"},
    )
    g.add_edge("qa", "post_analytical_gate")

    # ── Post-analytical gate → follow_up / insights / merge ──────────
    g.add_conditional_edges(
        "post_analytical_gate",
        _post_analytical_route,
        {
            "merge":           "merge",
            "follow_up":       "follow_up",
            "insights":        "insights",
            "recommendations": "recommendations",
        },
    )

    # ── follow_up, insights, recommendations all feed merge ───────────
    g.add_edge("follow_up",       "merge")
    g.add_edge("insights",        "merge")
    g.add_edge("recommendations", "merge")

    # ── Merge → END ──────────────────────────────────────────────────
    g.add_edge("merge", END)

    return g.compile()


# Module-level compiled graph (import this)
meeting_graph = build_graph()
