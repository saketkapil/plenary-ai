"""
backend/services/agents/action_item.py

Phase 4 — Action Item Extraction Agent (LangGraph node).

Testable in isolation:
    from backend.services.agents.action_item import action_item_node
    new_state = action_item_node(state)
"""

from __future__ import annotations

import logging
from typing import Any, Dict

from langchain_core.messages import HumanMessage, SystemMessage

from backend.services.agents.llm import get_agent_llm
from backend.services.agents.prompts.action_item import ACTION_ITEM_SYSTEM_PROMPT
from backend.services.agents.schemas import ActionItemOutput, AgentError
from backend.services.agents.state import MeetingAgentState
from backend.services.agents._base import build_transcript_context, parse_with_retry

logger = logging.getLogger(__name__)

_EMPTY_OUTPUT = ActionItemOutput(action_items=[], total=0)


def action_item_node(state: MeetingAgentState) -> Dict[str, Any]:
    """
    LangGraph node: extract action items from the transcript.
    Writes state["action_item_output"]. Never raises.
    """
    errors  = list(state.get("errors", []))
    context = build_transcript_context(state.get("transcript_chunks", []))

    if not context.strip():
        logger.warning("ActionItem: empty transcript — returning empty output")
        return {"action_item_output": _EMPTY_OUTPUT, "errors": errors}

    messages = [
        SystemMessage(content=ACTION_ITEM_SYSTEM_PROMPT),
        HumanMessage(content=f"Meeting transcript:\n\n{context}"),
    ]

    output, error = parse_with_retry(
        llm      = get_agent_llm(),
        messages = messages,
        schema   = ActionItemOutput,
        agent    = "action_item",
    )

    if error:
        errors.append(error)
        output = _EMPTY_OUTPUT

    logger.info("ActionItem: extracted %d items", output.total)
    return {"action_item_output": output, "errors": errors}
