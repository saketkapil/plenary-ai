"""
backend/services/agents/action_item.py

Phase 4 / Phase 7 — Action Item Extraction Agent (LangGraph node).

Phase 7: Uses build_agent_context() with task/commitment keyword hints so
         the agent receives the chunks most likely to contain action items,
         maximising recall within the per-agent token budget.
         Budget: AGENT_TOKEN_BUDGET_ACTION_ITEM.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List

from langchain_core.messages import HumanMessage, SystemMessage

from backend.services.agents._base import build_agent_context, parse_with_retry
from backend.services.agents.llm import get_agent_llm
from backend.services.agents.prompts.action_item import ACTION_ITEM_SYSTEM_PROMPT
from backend.services.agents.schemas import ActionItemOutput, AgentError
from backend.services.agents.state import MeetingAgentState

logger = logging.getLogger(__name__)

_EMPTY_OUTPUT = ActionItemOutput(action_items=[], total=0)


def _get_budget_and_keywords():
    try:
        from backend.config import settings
        keywords = [k.strip() for k in settings.AGENT_KEYWORDS_ACTION_ITEM.split(",") if k.strip()]
        return settings.AGENT_TOKEN_BUDGET_ACTION_ITEM, keywords
    except Exception:
        return 5200, []


def action_item_node(state: MeetingAgentState) -> Dict[str, Any]:
    """
    LangGraph node: extract action items from the transcript.
    Writes state["action_item_output"]. Never raises.

    Phase 7: keyword-filtered context so chunks containing task/commitment
    language are prioritised and the request stays within the TPM budget.
    """
    errors  = list(state.get("errors", []))
    chunks: List[Any] = state.get("transcript_chunks", [])

    max_tokens, keywords = _get_budget_and_keywords()
    context = build_agent_context(
        chunks        = chunks,
        agent         = "action_item",
        max_tokens    = max_tokens,
        keyword_hints = keywords,
    )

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
