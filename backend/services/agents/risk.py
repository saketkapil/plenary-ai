"""
backend/services/agents/risk.py

Phase 4 / Phase 7 — Risk Detection Agent (LangGraph node).

Phase 7: Uses build_agent_context() with risk/blocker keyword hints so the
         agent receives the chunks most likely to contain risk signals,
         within the per-agent token budget.
         Budget: AGENT_TOKEN_BUDGET_RISK.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List

from langchain_core.messages import HumanMessage, SystemMessage

from backend.services.agents._base import build_agent_context, parse_with_retry
from backend.services.agents.llm import get_agent_llm
from backend.services.agents.prompts.risk import RISK_SYSTEM_PROMPT
from backend.services.agents.schemas import AgentError, RiskOutput
from backend.services.agents.state import MeetingAgentState

logger = logging.getLogger(__name__)

_EMPTY_OUTPUT = RiskOutput(risks=[], total=0, critical_count=0)


def _get_budget_and_keywords():
    try:
        from backend.config import settings
        keywords = [k.strip() for k in settings.AGENT_KEYWORDS_RISK.split(",") if k.strip()]
        return settings.AGENT_TOKEN_BUDGET_RISK, keywords
    except Exception:
        return 5200, []


def risk_node(state: MeetingAgentState) -> Dict[str, Any]:
    """
    LangGraph node: detect risks, blockers, and unresolved issues.
    Writes state["risk_output"]. Never raises.

    Phase 7: keyword-filtered context so chunks containing risk/blocker
    language are prioritised within the TPM budget.
    """
    errors  = list(state.get("errors", []))
    chunks: List[Any] = state.get("transcript_chunks", [])

    max_tokens, keywords = _get_budget_and_keywords()
    context = build_agent_context(
        chunks        = chunks,
        agent         = "risk",
        max_tokens    = max_tokens,
        keyword_hints = keywords,
    )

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
