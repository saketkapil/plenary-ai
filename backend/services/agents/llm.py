"""
backend/services/agents/llm.py

Phase 4 — Shared Groq LLM client factory.

All agents import get_llm() so the client is constructed once per process.

Model notes
-----------
We use llama-3.3-70b-versatile for all agents.
For the Supervisor's intent classification (very small context, fast)
we allow overriding to llama-3.1-8b-instant for latency.

⚠ JSON mode: Groq supports response_format={"type": "json_object"} on
  llama-3.3-70b-versatile and llama-3.1-70b-versatile only.
  Use get_llm(json_mode=True) for agents that need strict JSON output.
"""

from __future__ import annotations

import logging
from functools import lru_cache
from typing import Optional

from langchain_groq import ChatGroq  # type: ignore

from backend.config import settings

logger = logging.getLogger(__name__)

_DEFAULT_MODEL     = getattr(settings, "GROQ_MODEL", "openai/gpt-oss-120b")
_FAST_MODEL        = getattr(settings, "GROQ_MODEL", "openai/gpt-oss-120b")
_DEFAULT_TEMP      = 0.1   # low temp → deterministic structured output
_SUPERVISOR_TEMP   = 0.0   # classification needs max determinism


# ---------------------------------------------------------------------------
# Cost tracking integration (Phase 6)
# ---------------------------------------------------------------------------

def _track_cost(
    model:     str,
    prompt_tokens: int,
    completion_tokens: int,
    meeting_id: Optional[int] = None,
    agent: Optional[str] = None,
) -> None:
    """
    Record Groq API cost for a single call.
    Falls back gracefully if cost tracker not available.
    """
    try:
        from backend.services.agents.optimization.cost_tracker import cost_tracker
        cost_tracker.record(
            meeting_id=meeting_id or 0,
            agent=agent or "unknown",
            model=model,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
        )
    except Exception as exc:
        logger.debug("Cost tracking skipped: %s", exc)


@lru_cache(maxsize=4)
def get_llm(
    model:     str   = _DEFAULT_MODEL,
    temp:      float = _DEFAULT_TEMP,
    json_mode: bool  = True,
) -> ChatGroq:
    """
    Return a cached ChatGroq instance.

    Parameters
    ----------
    model : str
        Groq model id.
    temp : float
        Sampling temperature.
    json_mode : bool
        When True, passes response_format={"type":"json_object"} to Groq.
    """
    if not settings.GROQ_API_KEY:
        raise RuntimeError(
            "GROQ_API_KEY is not set. Add it to your .env file."
        )

    kwargs: dict = dict(
        model       = model,
        temperature = temp,
        api_key     = settings.GROQ_API_KEY,
        max_tokens  = getattr(settings, "GROQ_MAX_TOKENS", 4096) or 4096,
    )

    # Groq JSON mode for supported models
    if json_mode and any(k in model for k in ("70b", "120b", "compound", "gpt", "qwen", "20b")):
        kwargs["model_kwargs"] = {"response_format": {"type": "json_object"}}

    logger.debug("Building ChatGroq: model=%s  temp=%.1f  json_mode=%s",
                 model, temp, json_mode)
    return ChatGroq(**kwargs)


def get_supervisor_llm() -> ChatGroq:
    """Fast, deterministic LLM for Supervisor classification."""
    return get_llm(model=_DEFAULT_MODEL, temp=_SUPERVISOR_TEMP, json_mode=True)


def get_agent_llm() -> ChatGroq:
    """Standard LLM for all specialist agents."""
    return get_llm(model=_DEFAULT_MODEL, temp=_DEFAULT_TEMP, json_mode=True)
