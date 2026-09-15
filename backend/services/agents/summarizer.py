"""
backend/services/agents/summarizer.py

Phase 4 / Phase 5.1 / Phase 7 — Meeting Summarizer Agent (LangGraph node).

Phase 5.1: executive_brief field added (schema_version 1.1).
Phase 7:   Uses build_agent_context() for per-agent token budgeting.
           Summarizer gets a broad context pass (no keyword filter) so it
           covers all themes. Token budget: AGENT_TOKEN_BUDGET_SUMMARIZER.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List

from langchain_core.messages import HumanMessage, SystemMessage

from backend.services.agents._base import build_agent_context, parse_with_retry
from backend.services.agents.llm import get_agent_llm
from backend.services.agents.prompts.summarizer import SUMMARIZER_SYSTEM_PROMPT
from backend.services.agents.schemas import AgentError, SummarizerOutput
from backend.services.agents.state import MeetingAgentState

logger = logging.getLogger(__name__)

_EMPTY_OUTPUT = SummarizerOutput(
    schema_version    = "1.1",
    executive_summary = "",
    detailed_summary  = "",
    key_highlights    = [],
    discussion_points = [],
    topic_summaries   = [],
    executive_brief   = "",
)


def _get_budget() -> int:
    try:
        from backend.config import settings
        return settings.AGENT_TOKEN_BUDGET_SUMMARIZER
    except Exception:
        return 4800


def summarizer_node(state: MeetingAgentState) -> Dict[str, Any]:
    """
    LangGraph node: produce a structured meeting summary.
    Writes state["summarizer_output"]. Never raises.

    Phase 7: uses build_agent_context() with no keyword filter (broad pass)
    so the summarizer sees the most representative spread of the transcript
    within its token budget.
    """
    errors = list(state.get("errors", []))
    chunks: List[Any] = state.get("transcript_chunks", [])

    # Broad pass — no keyword hints so sequential/balanced pruning applies,
    # giving the summarizer a representative sample of the full meeting.
    context = build_agent_context(
        chunks        = chunks,
        agent         = "summarizer",
        max_tokens    = _get_budget(),
        keyword_hints = None,   # intentionally broad
    )

    if not context.strip():
        logger.warning("Summarizer: empty transcript — returning empty output")
        return {"summarizer_output": _EMPTY_OUTPUT, "errors": errors}

    messages = [
        SystemMessage(content=SUMMARIZER_SYSTEM_PROMPT),
        HumanMessage(content=f"Meeting transcript:\n\n{context}"),
    ]

    output, error = parse_with_retry(
        llm      = get_agent_llm(),
        messages = messages,
        schema   = SummarizerOutput,
        agent    = "summarizer",
    )

    if error:
        errors.append(error)
        output = _EMPTY_OUTPUT

    logger.info(
        "Summarizer: highlights=%d  topics=%d  brief_chars=%d",
        len(output.key_highlights),
        len(output.topic_summaries),
        len(output.executive_brief),
    )
    return {"summarizer_output": output, "errors": errors}
