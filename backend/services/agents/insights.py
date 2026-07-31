"""
backend/services/agents/insights.py

Phase 5.4 — Meeting Insights Agent (LangGraph node).

Produces cross-cutting insights that no single Phase 4 agent generates
alone: overall sentiment, tone shifts, recurring topics, participation
balance, meeting effectiveness, and key tensions.

Runs AFTER the analytical fan-in (summarizer / action_item / decision /
risk) so it can consume all of their outputs. Runs in parallel with
follow_up since both read the same state keys without writing to each
other's key.

Activated by including AgentCapability.INSIGHTS in requested_caps.

Testable in isolation:
    from backend.services.agents.insights import insights_node
    new_state = insights_node(state)
"""

from __future__ import annotations

import json
import logging
from typing import Any, Dict

from langchain_core.messages import HumanMessage, SystemMessage

from backend.services.agents._base import build_transcript_context, parse_with_retry
from backend.services.agents.llm import get_agent_llm
from backend.services.agents.prompts.insights import INSIGHTS_SYSTEM_PROMPT
from backend.services.agents.schemas import AgentError, InsightsOutput
from backend.services.agents.state import MeetingAgentState

logger = logging.getLogger(__name__)

_EMPTY_OUTPUT = InsightsOutput(
    overall_sentiment     = "neutral",
    sentiment_shifts      = [],
    recurring_topics      = [],
    participation_note    = "",
    meeting_effectiveness = "medium",
    effectiveness_reason  = "",
    key_tensions          = [],
)


def insights_node(state: MeetingAgentState) -> Dict[str, Any]:
    """
    LangGraph node: produce cross-cutting meeting insights.
    Reads: summarizer_output, action_item_output, decision_output,
           risk_output, transcript_chunks.
    Writes: state["insights_output"].
    Never raises.
    """
    errors = list(state.get("errors", []))

    # ── Build structured input from upstream agent outputs ────────────
    summary_out  = state.get("summarizer_output")
    action_out   = state.get("action_item_output")
    decision_out = state.get("decision_output")
    risk_out     = state.get("risk_output")
    chunks       = state.get("transcript_chunks", [])

    # Build a compact transcript excerpt (first 4000 chars) for context
    transcript_excerpt = build_transcript_context(chunks, max_chars=4_000)

    # Serialize agent outputs — only include what exists
    structured_input = json.dumps(
        {
            "summary":      (
                {
                    "executive_summary": summary_out.executive_summary,
                    "key_highlights":    summary_out.key_highlights,
                    "topic_summaries":   [
                        {"topic": t.topic, "summary": t.summary}
                        for t in summary_out.topic_summaries
                    ],
                }
                if summary_out else None
            ),
            "action_items": (
                {
                    "action_items": [
                        {"task": a.task, "owner": a.owner,
                         "priority": a.priority.value,
                         "source": {"chunk_id": a.source.chunk_id,
                                    "start_time": a.source.start_time}
                         if a.source else None}
                        for a in action_out.action_items
                    ]
                }
                if action_out else None
            ),
            "decisions": (
                {
                    "decisions": [
                        {"description": d.description,
                         "participants": d.participants,
                         "source": {"chunk_id": d.source.chunk_id,
                                    "start_time": d.source.start_time}
                         if d.source else None}
                        for d in decision_out.decisions
                    ]
                }
                if decision_out else None
            ),
            "risks": (
                {
                    "risks": [
                        {"description": r.description,
                         "severity": r.severity.value,
                         "risk_type": r.risk_type}
                        for r in risk_out.risks
                    ]
                }
                if risk_out else None
            ),
            "transcript_excerpt": transcript_excerpt,
        },
        default=str,
        indent=2,
    )

    messages = [
        SystemMessage(content=INSIGHTS_SYSTEM_PROMPT),
        HumanMessage(
            content=(
                "Analyse this meeting data and return the insights JSON:\n\n"
                f"{structured_input}"
            )
        ),
    ]

    output, error = parse_with_retry(
        llm      = get_agent_llm(),
        messages = messages,
        schema   = InsightsOutput,
        agent    = "insights",
    )

    if error:
        errors.append(error)
        output = _EMPTY_OUTPUT

    logger.info(
        "Insights: sentiment=%s  effectiveness=%s  recurring=%d  shifts=%d  tensions=%d",
        output.overall_sentiment,
        output.meeting_effectiveness,
        len(output.recurring_topics),
        len(output.sentiment_shifts),
        len(output.key_tensions),
    )
    return {"insights_output": output, "errors": errors}
