"""
backend/services/agents/risk.py

Phase 4 — Risk Detection Agent (LangGraph node).

Testable in isolation:
    from backend.services.agents.risk import risk_node
    new_state = risk_node(state)
"""

from __future__ import annotations

import logging
from typing import Any, Dict

from langchain_core.messages import HumanMessage, SystemMessage

from backend.services.agents.llm import get_agent_llm
from backend.services.agents.prompts.risk import RISK_SYSTEM_PROMPT
from backend.services.agents.schemas import AgentError, RiskOutput
from backend.services.agents.state import MeetingAgentState
from backend.services.agents._base import build_transcript_context, parse_with_retry

logger = logging.getLogger(__name__)

_EMPTY_OUTPUT = RiskOutput(risks=[], total=0, critical_count=0)


def risk_node(state: MeetingAgentState) -> Dict[str, Any]:
    """
    LangGraph node: detect risks, blockers, and unresolved issues.
    Writes state["risk_output"]. Never raises.
    """
    errors  = list(state.get("errors", []))
    context = build_transcript_context(state.get("transcript_chunks", []))

    if not context.strip():
        logger.warning("Risk: empty transcript — returning empty output")
        return {"risk_output": _EMPTY_OUTPUT, "errors": errors}

    messages = [
        SystemMessage(content=RISK_SYSTEM_PROMPT),
        HumanMessage(content=f"Meeting transcript:\n\n{context}"),
    ]

    output, error = parse_with_retry(
        llm      = get_agent_llm(),
        messages = messages,
        schema   = RiskOutput,
        agent    = "risk",
    )

    if error:
        errors.append(error)
        output = _EMPTY_OUTPUT

    logger.info(
        "Risk: %d items (%d critical)", output.total, output.critical_count
    )
    return {"risk_output": output, "errors": errors}
