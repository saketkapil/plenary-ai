"""
backend/services/agents/decision.py

Phase 4 / Phase 7 — Decision Extraction Agent (LangGraph node).

Phase 7: Uses build_agent_context() with decision/agreement keyword hints
         so the agent receives the chunks most likely to contain final
         outcomes, within the per-agent token budget.
         Budget: AGENT_TOKEN_BUDGET_DECISION.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List

from langchain_core.messages import HumanMessage, SystemMessage

from backend.services.agents._base import build_agent_context, parse_with_retry
from backend.services.agents.llm import get_agent_llm
from backend.services.agents.prompts.decision import DECISION_SYSTEM_PROMPT
from backend.services.agents.schemas import AgentError, DecisionOutput
from backend.services.agents.state import MeetingAgentState

logger = logging.getLogger(__name__)

_EMPTY_OUTPUT = DecisionOutput(decisions=[], total=0)


def _get_budget_and_keywords():
    try:
        from backend.config import settings
        keywords = [k.strip() for k in settings.AGENT_KEYWORDS_DECISION.split(",") if k.strip()]
        return settings.AGENT_TOKEN_BUDGET_DECISION, keywords
    except Exception:
        return 5200, []


def decision_node(state: MeetingAgentState) -> Dict[str, Any]:
    """
    LangGraph node: identify decisions / agreements from the transcript.
    Writes state["decision_output"]. Never raises.

    Phase 7: keyword-filtered context so chunks containing decision/agreement
    language are prioritised within the TPM budget.
    """
    errors  = list(state.get("errors", []))
    chunks: List[Any] = state.get("transcript_chunks", [])

    max_tokens, keywords = _get_budget_and_keywords()
    context = build_agent_context(
        chunks        = chunks,
        agent         = "decision",
        max_tokens    = max_tokens,
        keyword_hints = keywords,
    )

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
