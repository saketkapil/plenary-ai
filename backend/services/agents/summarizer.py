"""
backend/services/agents/summarizer.py

Phase 4 — Meeting Summarizer Agent (LangGraph node).

Testable in isolation:
    from backend.services.agents.summarizer import summarizer_node
    new_state = summarizer_node(state)
"""

from __future__ import annotations

import json
import logging
from typing import Any, Dict

from langchain_core.messages import HumanMessage, SystemMessage

from backend.services.agents.llm import get_agent_llm
from backend.services.agents.prompts.summarizer import SUMMARIZER_SYSTEM_PROMPT
from backend.services.agents.schemas import AgentError, SummarizerOutput
from backend.services.agents.state import MeetingAgentState
from backend.services.agents._base import build_transcript_context, parse_with_retry

logger = logging.getLogger(__name__)

_EMPTY_OUTPUT = SummarizerOutput(
    executive_summary  = "",
    detailed_summary   = "",
    key_highlights     = [],
    discussion_points  = [],
    topic_summaries    = [],
)


def summarizer_node(state: MeetingAgentState) -> Dict[str, Any]:
    """
    LangGraph node: produce a structured meeting summary.
    Writes state["summarizer_output"]. Never raises.
    """
    errors  = list(state.get("errors", []))
    context = build_transcript_context(state.get("transcript_chunks", []))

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
        "Summarizer: highlights=%d  topics=%d",
        len(output.key_highlights), len(output.topic_summaries),
    )
    return {"summarizer_output": output, "errors": errors}
