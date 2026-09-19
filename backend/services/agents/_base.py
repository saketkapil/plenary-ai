"""
backend/services/agents/_base.py

Phase 4 — Shared helpers used by every agent node.
Phase 6 — Wired with TokenManager, Monitoring, and Guardrails.
Phase 7 — Per-agent context budgeting with keyword-relevance scoring.

Public API
----------
parse_with_retry(llm, messages, schema, agent, ...)
    Invoke LLM, parse JSON with retries, record usage.

build_transcript_context(chunks, max_chars=24_000)
    Format all chunks into a labelled string. max_chars is a safety
    ceiling; the real budget is controlled by TOKEN_MAX_CONTEXT. Used
    when no per-agent filtering is needed (e.g. legacy callers, QA).

build_agent_context(chunks, agent, max_tokens, keyword_hints=None)
    Phase 7 — Per-agent context budgeting:
    1. Keyword-relevance scoring: boost chunks whose text contains any
       keyword hint for this agent's task type.
    2. Token-aware pruning: use TokenManager to stay within max_tokens.
    3. Restore chronological order so the LLM sees a coherent narrative.
    4. Format and return the context string.
    5. Log estimated token count before the LLM call.

    The full transcript is NEVER modified in the database. Only the
    context string passed to each LLM request is budgeted.
"""

from __future__ import annotations

import json
import logging
import threading
import time
import warnings
from typing import Any, List, Optional, Tuple, Type, TypeVar

warnings.filterwarnings("ignore", message=".*allowed_objects.*")

from langchain_core.messages import BaseMessage, HumanMessage
from langchain_groq import ChatGroq  # type: ignore
from pydantic import BaseModel

from backend.services.agents.schemas import AgentError
from backend.services.agents.state import ChunkContext

logger = logging.getLogger(__name__)
MAX_RETRIES = 2

# Global lock and pacing timestamp to serialize concurrent agent calls to Groq
_LLM_LOCK = threading.Lock()
_LAST_INVOKE_TIME = 0.0
_MIN_INVOKE_SPACING = 1.0  # seconds between invocations to respect Groq burst RPM/TPM limits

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

    Retries up to MAX_RETRIES times on:
    - JSON / validation errors (appends a repair instruction each time)
    - 429 rate-limit errors (backs off with exponential delay up to 60s)

    Phase 6 additions:
    - Records token usage to CostTracker (when COST_TRACKING_ENABLED)
    - Records execution span to Monitor (when MONITORING_ENABLED)

    Returns (parsed_output, None) on success or (None, AgentError) on failure.
    """
    global _LAST_INVOKE_TIME
    from backend.config import settings

    msgs         = list(messages)
    retries      = 0
    start_ms     = time.monotonic() * 1000
    # Separate retry budgets: parse errors share MAX_RETRIES,
    # rate-limit retries get their own counter (up to 3 backoff attempts).
    rate_retries = 0
    MAX_RATE_RETRIES = 3

    attempt = 0
    while attempt <= MAX_RETRIES:
        try:
            with _LLM_LOCK:
                elapsed = time.monotonic() - _LAST_INVOKE_TIME
                if elapsed < _MIN_INVOKE_SPACING:
                    time.sleep(_MIN_INVOKE_SPACING - elapsed)
                response = llm.invoke(msgs)
                _LAST_INVOKE_TIME = time.monotonic()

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

        except Exception as exc:
            exc_str = str(exc)

            # ── 429 rate-limit: back off and retry transparently ──────
            if "429" in exc_str or "rate_limit_exceeded" in exc_str:
                if rate_retries >= MAX_RATE_RETRIES:
                    logger.error(
                        "[%s] rate-limit retry budget exhausted after %d attempts",
                        agent, rate_retries,
                    )
                    break

                # Parse the "try again in Xs" hint from the error message (cap at 20s)
                wait_sec = min(_parse_retry_after(exc_str, default=10.0), 20.0)
                # Add a small jitter so parallel agents don't all retry simultaneously
                import random
                wait_sec = wait_sec + random.uniform(0.5, 2.0)
                logger.warning(
                    "[%s] 429 rate-limit — backing off %.1fs (rate retry %d/%d)",
                    agent, wait_sec, rate_retries + 1, MAX_RATE_RETRIES,
                )
                time.sleep(wait_sec)
                rate_retries += 1
                # Do NOT increment `attempt` — rate-limit retry doesn't
                # count against the parse-error budget.
                continue

            # ── JSON / schema parse error ─────────────────────────────
            if isinstance(exc, (json.JSONDecodeError, ValueError, TypeError)):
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
                attempt += 1
                continue

            # ── Any other unexpected error ────────────────────────────
            logger.error("[%s] unexpected error: %s", agent, exc)
            break

        attempt += 1

    # All retries exhausted
    error = AgentError(
        agent   = agent,
        message = f"Failed after {MAX_RETRIES + 1} parse attempts / {rate_retries} rate-limit retries.",
        retries = retries,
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


def _parse_retry_after(error_str: str, default: float = 10.0) -> float:
    """
    Extract the 'try again in Xs' wait time from a Groq 429 error string.
    Falls back to *default* seconds if no number is found.
    """
    import re
    m = re.search(r"try again in\s+([\d.]+)s", error_str, re.IGNORECASE)
    if m:
        try:
            return float(m.group(1))
        except ValueError:
            pass
    return default


# ---------------------------------------------------------------------------
# Phase 7 — Per-agent keyword-filtered context builder
# ---------------------------------------------------------------------------

def build_agent_context(
    chunks:         List[ChunkContext],
    agent:          str,
    max_tokens:     int,
    keyword_hints:  Optional[List[str]] = None,
) -> str:
    """
    Build a transcript context string optimised for a specific agent.

    Unlike ``build_transcript_context`` which naively takes the first N
    chars, this function:

    1. **Keyword-relevance scoring** — each chunk gets a relevance score
       based on how many keyword_hints appear in its text (case-insensitive).
       Chunks with hits are scored higher so they survive pruning.
       No chunk is unconditionally excluded — this is boost-only, not filter.

    2. **Token-aware pruning** — uses TokenManager to stay within max_tokens,
       ordering candidates by (has_keyword_hit DESC, chunk_id ASC) so the
       model sees the most relevant content first, then fills remaining budget
       with sequential chunks.

    3. **Chronological restoration** — result chunks are re-sorted by
       chunk_id/start_time so the LLM reads a coherent narrative arc.

    4. **Token logging** — logs estimated input token count before returning
       so operators can verify the budget without waiting for the LLM response.

    The full transcript is NEVER modified in the database. This function
    only shapes the string sent to each LLM call.

    Parameters
    ----------
    chunks : list of ChunkContext
        All transcript chunks for this meeting (typically 30–200 chunks).
    agent : str
        Agent name for log messages (e.g. "action_item", "summarizer").
    max_tokens : int
        Hard token budget for the context string alone. System prompt +
        this + expected completion must fit within the model's TPM limit.
    keyword_hints : list of str, optional
        Task-relevant keywords. Chunks containing these words get a
        relevance boost during pruning. If None or empty, falls back to
        purely sequential (chronological) pruning.

    Returns
    -------
    str
        Formatted context ready to inject as the HumanMessage transcript.
    """
    if not chunks:
        logger.info("[%s] build_agent_context: no chunks, returning empty context", agent)
        return ""

    # ── Step 1: keyword-relevance scoring ────────────────────────────
    hints_lower: List[str] = [k.strip().lower() for k in (keyword_hints or []) if k.strip()]
    scored: List[ChunkContext] = []

    for chunk in chunks:
        text_lower = (chunk.get("text") or "").lower()
        if hints_lower:
            # Count distinct keyword hits (not total occurrences) for a
            # balanced signal — one long mention doesn't dominate.
            hit_count = sum(1 for kw in hints_lower if kw in text_lower)
            # Normalise to [0, 1]: full score if every keyword appears
            kw_score = min(1.0, hit_count / max(1, len(hints_lower))) if hit_count > 0 else 0.0
        else:
            kw_score = 0.0

        # Combine with any existing vector similarity score.
        # existing score is in [0,1]; kw_score is in [0,1].
        # Weight: 60% keyword relevance + 40% vector score (or 100% kw if
        # no vector score is present, which is typical for bulk-loaded chunks).
        existing_score = chunk.get("score") or 0.0
        combined_score = (0.6 * kw_score + 0.4 * existing_score) if kw_score > 0 else existing_score

        # Shallow-copy the chunk dict so we don't mutate the state
        enriched = dict(chunk)
        enriched["score"]     = combined_score
        enriched["_kw_score"] = kw_score
        scored.append(enriched)  # type: ignore[arg-type]

    # ── Step 2: token-aware pruning ───────────────────────────────────
    # Sort by score descending, then by chunk_id ascending (stable ordering
    # within the same score tier preserves meeting narrative order for
    # equal-relevance chunks).
    scored.sort(key=lambda c: (-c.get("score", 0.0), c.get("chunk_id", 0)))
    pruned = _prune_to_token_budget(scored, max_tokens, agent)

    # ── Step 3: restore chronological order ──────────────────────────
    pruned.sort(key=lambda c: (c.get("chunk_id") or 0, c.get("start_time") or 0.0))

    # ── Step 4: format context string ────────────────────────────────
    context = _format_chunks(pruned)

    # ── Step 5: log estimated token count ────────────────────────────
    _log_token_estimate(agent, chunks, pruned, context)

    return context


def _prune_to_token_budget(
    chunks:     List[Any],
    max_tokens: int,
    agent:      str,
) -> List[Any]:
    """
    Greedily fill max_tokens with chunks in the given order.
    Uses TokenManager for counting; falls back to word-based estimation.
    """
    try:
        from backend.services.agents.optimization.token_manager import token_manager
        count_fn = token_manager.count_tokens
    except Exception:
        count_fn = _estimate_tokens_from_text  # type: ignore[assignment]

    result: List[Any] = []
    total_tokens = 0

    for chunk in chunks:
        text   = (chunk.get("text") or "").strip()
        # Include chunk header overhead (~10 tokens per chunk header)
        tokens = count_fn(text) + 10
        if total_tokens + tokens > max_tokens:
            continue  # Skip this chunk but keep trying smaller ones
        result.append(chunk)
        total_tokens += tokens

    logger.debug(
        "[%s] pruned %d → %d chunks (~%d tokens)",
        agent, len(chunks), len(result), total_tokens,
    )
    return result


def _log_token_estimate(
    agent:    str,
    original: List[Any],
    pruned:   List[Any],
    context:  str,
) -> None:
    """Log estimated input tokens for this agent's context before the LLM call."""
    try:
        from backend.services.agents.optimization.token_manager import token_manager
        estimated_tokens = token_manager.count_tokens(context)
    except Exception:
        estimated_tokens = _estimate_tokens_from_text(context)

    kw_hit_count = sum(1 for c in pruned if c.get("_kw_score", 0.0) > 0)

    logger.info(
        "[%s] context budget: original=%d chunks | selected=%d chunks "
        "(%d with keyword hits) | estimated_context_tokens=%d",
        agent,
        len(original),
        len(pruned),
        kw_hit_count,
        estimated_tokens,
    )


# ---------------------------------------------------------------------------
# Legacy transcript context formatter (Phase 4 + Phase 6 token pruning)
# ---------------------------------------------------------------------------

def build_transcript_context(
    chunks:    List[ChunkContext],
    max_chars: int = 24_000,
) -> str:
    """
    Format all chunks into a labelled string.

    max_chars is a safety ceiling against extremely long transcripts, but
    the real token budget is enforced by TOKEN_MAX_CONTEXT via
    _maybe_prune_by_tokens (Phase 6 hook).

    Use ``build_agent_context()`` for task-specific per-agent budgeting.
    This function is retained for backward compatibility (QA agent uses it
    after its own vector retrieval has already selected the relevant chunks).

    Phase 6: if TOKEN_MAX_CONTEXT is set and TokenManager is available,
    prunes chunks by token count before formatting (dedup + top-scored).
    Truncates at *max_chars* as a final safety guard.
    """
    if not chunks:
        return ""

    # ── Phase 6: token-aware pruning ─────────────────────────────────
    chunks = _maybe_prune_by_tokens(chunks)

    return _format_chunks_with_char_limit(chunks, max_chars)


def _format_chunks(chunks: List[Any]) -> str:
    """Format a chunk list into the standard labelled string (no char limit)."""
    parts: List[str] = []
    for i, chunk in enumerate(chunks):
        speaker = chunk.get("speaker") or "Unknown"
        start   = _fmt_time(chunk.get("start_time"))
        end     = _fmt_time(chunk.get("end_time"))
        text    = (chunk.get("text") or "").strip()
        cid     = chunk.get("chunk_id", i)
        parts.append(f"[Chunk {cid} | {speaker} | {start} – {end}]\n{text}")
    return "\n\n".join(parts)


def _format_chunks_with_char_limit(chunks: List[Any], max_chars: int) -> str:
    """Format chunks, stopping when cumulative chars exceed max_chars."""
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


def _estimate_tokens_from_text(text: str) -> int:
    """Rough token estimate when tiktoken is unavailable: words * 1.3."""
    return int(len(text.split()) * 1.3)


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
