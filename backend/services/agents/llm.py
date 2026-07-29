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

from langchain_groq import ChatGroq  # type: ignore

from backend.config import settings

logger = logging.getLogger(__name__)

_DEFAULT_MODEL     = "llama-3.3-70b-versatile"
_FAST_MODEL        = "llama-3.1-8b-instant"
_DEFAULT_TEMP      = 0.1   # low temp → deterministic structured output
_SUPERVISOR_TEMP   = 0.0   # classification needs max determinism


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
        Only supported on the 70b models — automatically disabled for 8b.
    """
    if not settings.GROQ_API_KEY:
        raise RuntimeError(
            "GROQ_API_KEY is not set. Add it to your .env file."
        )

    kwargs: dict = dict(
        model       = model,
        temperature = temp,
        api_key     = settings.GROQ_API_KEY,
    )

    # Groq JSON mode is only reliable on 70b+ models
    if json_mode and "70b" in model:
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
