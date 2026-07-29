"""
backend/services/agents/follow_up.py

Phase 4 — Follow-Up Agent (LangGraph node).

Consumes upstream agent outputs (summarizer, action_item, decision) rather
than the raw transcript.  Must run AFTER those agents complete.

Testable in isolation:
    from backend.services.agents.follow_up import follow_up_node
    state["summarizer_output"]  = SummarizerOutput(...)
    state["action_item_output"] = ActionItemOutput(...)
    state["decision_output"]    = DecisionOutput(...)
    new_state = follow_up_node(state)
"""

from __future__ import annotations

import json
import logging
from typing import Any, Dict

from langchain_core.messages import HumanMessage, SystemMessage

from backend.services.agents._base import parse_with_retry
from backend.services.agents.llm import get_agent_llm
from backend.services.agents.prompts.follow_up import FOLLOW_UP_SYSTEM_PROMPT
from backend.services.agents.schemas import (
    AgentError,
    FollowUpOutput,
)
from backend.services.agents.state import MeetingAgentState

logger = logging.getLogger(__name__)

_EMPTY_OUTPUT = FollowUpOutput(
    follow_up_email = "",
    meeting_minutes = "",
    next_agenda     = [],
    reminders       = [],
)


def follow_up_node(state: MeetingAgentState) -> Dict[str, Any]:
    """
    LangGraph node: generate follow-up email, minutes, agenda, reminders.
    Reads summarizer_output, action_item_output, decision_output from state.
    Writes state["follow_up_output"]. Never raises.
    """
    errors = list(state.get("errors", []))

    # ── Build structured input from upstream agent outputs ────────────
    summary_out     = state.get("summarizer_output")
    action_out      = state.get("action_item_output")
    decision_out    = state.get("decision_output")
    risk_out        = state.get("risk_output")
    metadata        = state.get("meeting_metadata", {})

    # If all upstream outputs are missing, we can still try with empty inputs
    summary_text = (
        summary_out.executive_summary if summary_out else "No summary available."
    )
    action_items = (
        [a.model_dump() for a in action_out.action_items]
        if action_out else []
    )
    decisions = (
        [d.model_dump() for d in decision_out.decisions]
        if decision_out else []
    )
    risks = (
        [r.model_dump() for r in risk_out.risks]
        if risk_out else []
    )

    structured_input = json.dumps(
        {
            "meeting_metadata": metadata,
            "summary":          summary_text,
            "action_items":     action_items,
            "decisions":        decisions,
            "risks":            risks,
        },
        default=str,
        indent=2,
    )

    messages = [
        SystemMessage(content=FOLLOW_UP_SYSTEM_PROMPT),
        HumanMessage(
            content=(
                "Generate all follow-up artifacts from this structured meeting data:\n\n"
                f"{structured_input}"
            )
        ),
    ]

    output, error = parse_with_retry(
        llm      = get_agent_llm(),
        messages = messages,
        schema   = FollowUpOutput,
        agent    = "follow_up",
    )

    if error:
        errors.append(error)
        output = _EMPTY_OUTPUT

    logger.info(
        "FollowUp: email=%d chars  minutes=%d chars  agenda=%d  reminders=%d",
        len(output.follow_up_email),
        len(output.meeting_minutes),
        len(output.next_agenda),
        len(output.reminders),
    )
    return {"follow_up_output": output, "errors": errors}
