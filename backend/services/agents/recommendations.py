"""
backend/services/agents/recommendations.py

Phase 5.5 — Smart Recommendations Agent (LangGraph node).

Generates 2-4 concrete, process-level next steps derived from the
decisions, risks, and action items produced by upstream agents. Each
recommendation cites exactly which upstream output it came from using
the SourceRef pattern (same convention as QA citations).

Distinction from Follow-Up agent
---------------------------------
Follow-Up drafts COMMUNICATIONS (email, minutes, reminders).
This agent recommends PROCESS CHANGES and OWNERSHIP DECISIONS —
e.g. "assign an escalation owner to the unresolved auth blocker."

Runs in parallel with follow_up and insights at post_analytical_gate.
Activated by AgentCapability.RECOMMENDATIONS in requested_caps.

Testable in isolation:
    from backend.services.agents.recommendations import recommendations_node
    new_state = recommendations_node(state)
"""

from __future__ import annotations

import json
import logging
from typing import Any, Dict

from langchain_core.messages import HumanMessage, SystemMessage

from backend.services.agents._base import parse_with_retry
from backend.services.agents.llm import get_agent_llm
from backend.services.agents.prompts.recommendations import RECOMMENDATIONS_SYSTEM_PROMPT
from backend.services.agents.schemas import AgentError, RecommendationOutput
from backend.services.agents.state import MeetingAgentState

logger = logging.getLogger(__name__)

_EMPTY_OUTPUT = RecommendationOutput(recommendations=[], total=0)


def recommendations_node(state: MeetingAgentState) -> Dict[str, Any]:
    """
    LangGraph node: generate smart, cited process recommendations.
    Reads: summarizer_output, action_item_output, decision_output,
           risk_output.
    Writes: state["recommendations_output"].
    Never raises.
    """
    errors = list(state.get("errors", []))

    summary_out  = state.get("summarizer_output")
    action_out   = state.get("action_item_output")
    decision_out = state.get("decision_output")
    risk_out     = state.get("risk_output")

    # ── Build compact input for the LLM ──────────────────────────────
    structured_input = json.dumps(
        {
            "summary": (
                {"executive_brief": summary_out.executive_brief}
                if summary_out else None
            ),
            "action_items": (
                [
                    {
                        "index":    i,
                        "task":     a.task,
                        "owner":    a.owner,
                        "priority": a.priority.value,
                        "deadline": a.deadline,
                    }
                    for i, a in enumerate(action_out.action_items)
                ]
                if action_out else []
            ),
            "decisions": (
                [
                    {
                        "index":        i,
                        "description":  d.description,
                        "participants": d.participants,
                        "type":         d.decision_type,
                    }
                    for i, d in enumerate(decision_out.decisions)
                ]
                if decision_out else []
            ),
            "risks": (
                [
                    {
                        "index":       i,
                        "description": r.description,
                        "severity":    r.severity.value,
                        "risk_type":   r.risk_type,
                        "mitigation":  r.mitigation,
                        "owner":       r.owner,
                    }
                    for i, r in enumerate(risk_out.risks)
                ]
                if risk_out else []
            ),
        },
        default=str,
        indent=2,
    )

    # Early-exit: if there's nothing to recommend on, return empty
    has_content = any([
        action_out and action_out.total > 0,
        decision_out and decision_out.total > 0,
        risk_out and risk_out.total > 0,
    ])
    if not has_content:
        logger.info("Recommendations: no upstream data — returning empty output")
        return {"recommendations_output": _EMPTY_OUTPUT, "errors": errors}

    messages = [
        SystemMessage(content=RECOMMENDATIONS_SYSTEM_PROMPT),
        HumanMessage(
            content=(
                "Generate 2-4 smart recommendations from this meeting data:\n\n"
                f"{structured_input}"
            )
        ),
    ]

    output, error = parse_with_retry(
        llm      = get_agent_llm(),
        messages = messages,
        schema   = RecommendationOutput,
        agent    = "recommendations",
    )

    if error:
        errors.append(error)
        output = _EMPTY_OUTPUT

    # Validate citation integrity — warn but don't fail if a source ref
    # points to an out-of-range index (LLM may hallucinate indices)
    _validate_sources(output, action_out, decision_out, risk_out)

    logger.info(
        "Recommendations: %d recommendations  (high=%d medium=%d low=%d)",
        output.total,
        sum(1 for r in output.recommendations if r.priority == "high"),
        sum(1 for r in output.recommendations if r.priority == "medium"),
        sum(1 for r in output.recommendations if r.priority == "low"),
    )
    return {"recommendations_output": output, "errors": errors}


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _validate_sources(
    output:       RecommendationOutput,
    action_out,
    decision_out,
    risk_out,
) -> None:
    """
    Warn when a SourceRef.item_index is out of range for its agent.
    Does NOT modify the output — citations are passed through as-is so
    the frontend can gracefully handle them. Just logs the anomaly.
    """
    limits = {
        "action_item": (action_out.total  if action_out  else 0),
        "decision":    (decision_out.total if decision_out else 0),
        "risk":        (risk_out.total     if risk_out     else 0),
        "summarizer":  1,   # single object, not a list
    }
    for rec in output.recommendations:
        for src in rec.sources:
            max_idx = limits.get(src.agent, 0)
            if src.item_index is not None and src.item_index >= max_idx:
                logger.warning(
                    "Recommendations: SourceRef out of range — agent=%s index=%d max=%d",
                    src.agent, src.item_index, max_idx,
                )
