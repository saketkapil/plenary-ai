"""
backend/services/agents/decision.py

Phase 4 — Decision Extraction Agent (LangGraph node).

Testable in isolation:
    from backend.services.agents.decision import decision_node
    new_state = decision_node(state)
"""

from __future__ import annotations

import logging
from typing import Any, Dict

from langchain_core.messages import HumanMessage, SystemMessage

from backend.services.agents.llm import get_agent_llm
from backend.services.agents.prompts.decision import DECISION_SYSTEM_PROMPT
from backend.services.agents.schemas import AgentError, DecisionOutput
from backend.services.agents.state import MeetingAgentState
from backend.services.agents._base import build_transcript_context, parse_with_retry

logger = logging.getLogger(__name__)

_EMPTY_OUTPUT = DecisionOutput(decisions=[], total=0)


def decision_node(state: MeetingAgentState) -> Dict[str, Any]:
    """
    LangGraph node: identify decisions / agreements from the transcript.
    Writes state["decision_output"]. Never raises.
    """
    errors  = list(state.get("errors", []))
    context = build_transcript_context(state.get("transcript_chunks", []))

    if not context.strip():
        logger.warning("Decision: empty transcript — returning empty output")
        return {"decision_output": _EMPTY_OUTPUT, "errors": errors}

    messages = [
        SystemMessage(content=DECISION_SYSTEM_PROMPT),
        HumanMessage(content=f"Meeting transcript:\n\n{context}"),
    ]

    output, error = parse_with_retry(
        llm      = get_agent_llm(),
        messages = messages,
        schema   = DecisionOutput,
        agent    = "decision",
    )

    if error:
        errors.append(error)
        output = _EMPTY_OUTPUT

    logger.info("Decision: extracted %d decisions", output.total)
    return {"decision_output": output, "errors": errors}
