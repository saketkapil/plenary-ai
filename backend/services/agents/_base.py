"""
backend/services/agents/_base.py

Phase 4 — Shared helpers used by every agent node.
Phase 6 — Wired with TokenManager, Monitoring, and Guardrails.

parse_with_retry         — invoke LLM, parse JSON, retry up to MAX_RETRIES.
                           Phase 6: records token usage + monitoring span.
build_transcript_context — format chunk list into a readable string for prompts.
                           Phase 6: prunes chunks to TOKEN_MAX_CONTEXT if needed.
"""

from __future__ import annotations

import json
import logging
import time
from typing import Any, List, Optional, Tuple, Type, TypeVar

from langchain_core.messages import BaseMessage, HumanMessage
from langchain_groq import ChatGroq  # type: ignore
from pydantic import BaseModel

from backend.services.agents.schemas import AgentError
from backend.services.agents.state import ChunkContext

logger = logging.getLogger(__name__)
MAX_RETRIES = 2

T = TypeVar("T", bound=BaseModel)


# ---------------------------------------------------------------------------
# JSON + Pydantic parse with retry  (Phase 4 + Phase 6 monitoring)
# ---------------------------------------------------------------------------

def parse_with_retry(
    llm:      ChatGroq,
    messages: List[BaseMessage],
    schema:   Type[T],
    agent:    str,
    meeting_id:  int = 0,
    user_id:     Optional[int] = None,
) -> Tuple[Optional[T], Optional[AgentError]]:
    """
    Invoke *llm* with *messages*, parse the response as *schema*.

    Retries up to MAX_RETRIES times on JSON / validation errors, appending
    a repair instruction each time.

    Phase 6 additions:
    - Records token usage to CostTracker (when COST_TRACKING_ENABLED)
    - Records execution span to Monitor (when MONITORING_ENABLED)
    - Estimates prompt tokens via TokenManager for cost attribution

    Returns (parsed_output, None) on success or (None, AgentError) on failure.
    """
    from backend.config import settings

    msgs     = list(messages)
    retries  = 0
    start_ms = time.monotonic() * 1000

    for attempt in range(MAX_RETRIES + 1):
        try:
            response = llm.invoke(msgs)
            raw      = response.content.strip()

            # Strip markdown code fences if the model adds them
            if raw.startswith("```"):
                raw = raw.split("```")[1]
                if raw.startswith("json"):
                    raw = raw[4:]
                raw = raw.strip()

            data   = json.loads(raw)
            result = schema(**data)

            # ── Phase 6: record usage metrics ────────────────────────
            _record_usage(
                agent             = agent,
                meeting_id        = meeting_id,
                user_id           = user_id,
                messages          = msgs,
                completion_text   = raw,
                model             = getattr(llm, "model_name", "") or "",
                start_ms          = start_ms,
                retries           = retries,
                error             = None,
                settings          = settings,
            )

            return result, None

        except (json.JSONDecodeError, ValueError, TypeError) as exc:
            logger.warning("[%s] parse error (attempt %d/%d): %s",
                           agent, attempt + 1, MAX_RETRIES + 1, exc)
            retries += 1
            if attempt < MAX_RETRIES:
                msgs.append(
                    HumanMessage(
                        content=(
                            "Your previous response could not be parsed as valid JSON "
                            f"matching the required schema. Error: {exc}. "
                            "Return ONLY the JSON object — no markdown, no prose."
                        )
                    )
                )

    # All retries exhausted
    error = AgentError(
        agent   = agent,
        message = f"Failed to produce valid JSON after {MAX_RETRIES + 1} attempts.",
        retries = MAX_RETRIES,
    )

    _record_usage(
        agent           = agent,
        meeting_id      = meeting_id,
        user_id         = user_id,
        messages        = msgs,
        completion_text = "",
        model           = getattr(llm, "model_name", "") or "",
        start_ms        = start_ms,
        retries         = retries,
        error           = error.message,
        settings        = settings,
    )

    return None, error


# ---------------------------------------------------------------------------
# Transcript context formatter (Phase 4 + Phase 6 token pruning)
# ---------------------------------------------------------------------------

def build_transcript_context(
    chunks:    List[ChunkContext],
    max_chars: int = 24_000,
) -> str:
    """
    Convert a list of ChunkContext dicts into a numbered, labelled string
    suitable for injection into any agent's prompt.

    Format per chunk:
        [Chunk {n} | {speaker} | {HH:MM:SS} – {HH:MM:SS}]
        {text}

    Phase 6: if TOKEN_MAX_CONTEXT is set and TokenManager is available,
    prunes chunks by token count before formatting (dedup + top-scored).
    Truncates at *max_chars* as a final safety guard.
    """
    if not chunks:
        return ""

    # ── Phase 6: token-aware pruning ─────────────────────────────────
    chunks = _maybe_prune_by_tokens(chunks)

    parts: List[str] = []
    total = 0

    for i, chunk in enumerate(chunks):
        speaker = chunk.get("speaker") or "Unknown"
        start   = _fmt_time(chunk.get("start_time"))
        end     = _fmt_time(chunk.get("end_time"))
        text    = (chunk.get("text") or "").strip()
        cid     = chunk.get("chunk_id", i)

        block = f"[Chunk {cid} | {speaker} | {start} – {end}]\n{text}"
        total += len(block)

        if total > max_chars:
            parts.append(
                f"\n[...transcript truncated at {max_chars:,} chars "
                f"({len(chunks) - i} chunks omitted)...]"
            )
            break

        parts.append(block)

    return "\n\n".join(parts)


def _fmt_time(seconds: Optional[Any]) -> str:
    if seconds is None:
        return "?"
    try:
        t = int(float(seconds))
        h, m, s = t // 3600, (t % 3600) // 60, t % 60
        return f"{h:02d}:{m:02d}:{s:02d}"
    except (ValueError, TypeError):
        return "?"


# ---------------------------------------------------------------------------
# Phase 6 internal helpers
# ---------------------------------------------------------------------------

def _maybe_prune_by_tokens(
    chunks: List[ChunkContext],
) -> List[ChunkContext]:
    """
    Prune chunks to fit within TOKEN_MAX_CONTEXT using TokenManager.
    Returns original list unchanged if Phase 6 is not configured.
    """
    try:
        from backend.config import settings
        from backend.services.agents.optimization.token_manager import token_manager

        max_tokens = settings.TOKEN_MAX_CONTEXT
        if max_tokens <= 0:
            return chunks

        # Deduplicate first
        unique = token_manager.deduplicate_chunks(list(chunks))

        # Prune to fit token budget
        pruned = token_manager.prune_chunks(
            unique,
            max_tokens = max_tokens,
            strategy   = settings.TOKEN_PRUNE_STRATEGY,
        )

        if len(pruned) < len(chunks):
            logger.debug(
                "_base: token pruning %d → %d chunks (max_tokens=%d)",
                len(chunks), len(pruned), max_tokens,
            )

        return pruned

    except Exception:
        # Never fail due to Phase 6 infrastructure — return original
        return chunks


def _record_usage(
    agent:           str,
    meeting_id:      int,
    user_id:         Optional[int],
    messages:        List[BaseMessage],
    completion_text: str,
    model:           str,
    start_ms:        float,
    retries:         int,
    error:           Optional[str],
    settings:        Any,
) -> None:
    """
    Record token usage + monitoring span (Phase 6).
    All errors are swallowed — never break existing agents.
    """
    try:
        from backend.services.agents.optimization.token_manager import token_manager
        from backend.services.agents.optimization.cost_tracker import cost_tracker
        from backend.services.agents.optimization.monitoring import monitor

        # Estimate token counts
        prompt_text   = " ".join(m.content for m in messages if hasattr(m, "content"))
        prompt_tokens = token_manager.count_tokens(prompt_text)
        comp_tokens   = token_manager.count_tokens(completion_text)

        duration_ms = time.monotonic() * 1000 - start_ms

        # Cost tracking
        if getattr(settings, "COST_TRACKING_ENABLED", True):
            cost_tracker.record(
                meeting_id        = meeting_id,
                agent             = agent,
                model             = model,
                prompt_tokens     = prompt_tokens,
                completion_tokens = comp_tokens,
                user_id           = user_id,
            )

        # Monitoring span
        if getattr(settings, "MONITORING_ENABLED", True):
            monitor.record_simple(
                agent             = agent,
                meeting_id        = meeting_id,
                duration_ms       = duration_ms,
                prompt_tokens     = prompt_tokens,
                completion_tokens = comp_tokens,
                model             = model,
                retries           = retries,
                error             = error,
                user_id           = user_id,
            )

    except Exception as exc:
        logger.debug("_base._record_usage failed (non-critical): %s", exc)
