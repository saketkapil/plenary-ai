"""
backend/services/agents/optimization/token_manager.py

Phase 6.2 — Token Manager.

Provides token counting, context pruning, deduplication, smart truncation,
and sliding window context management.

Supports multiple tokenizers:
  - tiktoken (GPT/OpenAI models, used for Groq llama)
  - HuggingFace transformers (arbitrary models)
  - Fallback: len(text.split()) * 1.3 (rough estimate)

Public API
----------
    tm = TokenManager()

    # Count tokens
    count = tm.count_tokens("some text...")

    # Prune chunks to fit within a limit
    pruned = tm.prune_chunks(chunks, max_tokens=4000)

    # Deduplicate chunks by content hash
    unique = tm.deduplicate_chunks(chunks)

    # Smart truncate (keep start + end, cut middle)
    short = tm.truncate_text(long_text, max_tokens=1000)

    # Sliding window (for long transcripts)
    for window in tm.sliding_window(chunks, window_size=50, overlap=10):
        process(window)
"""

from __future__ import annotations

import hashlib
import logging
from typing import Any, Dict, Iterator, List, Optional

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Token Manager
# ---------------------------------------------------------------------------

class TokenManager:
    """
    Token counting, pruning, dedup, truncation, and sliding window utility.

    Lazy-loads tiktoken on first use to avoid import-time dependency.
    Falls back to word-count estimation if tiktoken unavailable.
    """

    def __init__(self, model: str = "gpt-4") -> None:
        """
        Parameters
        ----------
        model : str
            Tokenizer model id. "gpt-4" is compatible with llama-3.x
            (similar tokenization). Falls back to cl100k_base if unavailable.
        """
        self.model = model
        self._tokenizer = None    # loaded lazily
        self._encoding_name = None
        self._fallback_mode = False

    # ------------------------------------------------------------------
    # Token counting
    # ------------------------------------------------------------------

    def count_tokens(self, text: str) -> int:
        """
        Count tokens in *text* using tiktoken.

        Falls back to (word_count * 1.3) if tiktoken unavailable.
        """
        if self._fallback_mode:
            return _estimate_tokens(text)

        try:
            enc = self._get_tokenizer()
            return len(enc.encode(text))
        except Exception as exc:
            logger.warning("tiktoken encoding failed: %s — falling back", exc)
            self._fallback_mode = True
            return _estimate_tokens(text)

    def count_tokens_batch(self, texts: List[str]) -> List[int]:
        """Count tokens for multiple strings in one batch (for efficiency)."""
        if self._fallback_mode:
            return [_estimate_tokens(t) for t in texts]

        try:
            enc = self._get_tokenizer()
            return [len(enc.encode(t)) for t in texts]
        except Exception:
            self._fallback_mode = True
            return [_estimate_tokens(t) for t in texts]

    # ------------------------------------------------------------------
    # Chunk pruning
    # ------------------------------------------------------------------

    def prune_chunks(
        self,
        chunks:     List[Dict[str, Any]],
        max_tokens: int,
        strategy:   str = "top-scored",
    ) -> List[Dict[str, Any]]:
        """
        Prune a list of transcript chunks to fit within *max_tokens*.

        Parameters
        ----------
        chunks : list of dict
            Each chunk should have {"text": str, "score": float, ...}.
        max_tokens : int
            Target token budget.
        strategy : str
            "top-scored"  → keep highest-scored chunks until budget exhausted
            "sequential"  → keep chunks in order until budget exhausted
            "balanced"    → keep start + end, drop middle if needed

        Returns
        -------
        list of dict
            Pruned chunk list (may be shorter than input).
        """
        if not chunks:
            return []

        # Compute token counts
        counts = self.count_tokens_batch([c.get("text", "") for c in chunks])
        for c, cnt in zip(chunks, counts):
            c["_token_count"] = cnt

        total = sum(counts)
        if total <= max_tokens:
            # No pruning needed
            return chunks

        logger.debug(
            "TokenManager.prune_chunks: %d → ? chunks (total=%d, limit=%d, strategy=%s)",
            len(chunks), total, max_tokens, strategy,
        )

        if strategy == "top-scored":
            return _prune_top_scored(chunks, max_tokens)
        elif strategy == "balanced":
            return _prune_balanced(chunks, max_tokens)
        else:  # sequential
            return _prune_sequential(chunks, max_tokens)

    # ------------------------------------------------------------------
    # Deduplication
    # ------------------------------------------------------------------

    def deduplicate_chunks(
        self,
        chunks: List[Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
        """
        Remove duplicate chunks by text hash, preserving order.

        Returns a new list with duplicates removed (first occurrence kept).
        """
        seen: set = set()
        unique: List[Dict[str, Any]] = []

        for c in chunks:
            text = c.get("text", "").strip()
            h = hashlib.md5(text.encode()).hexdigest()
            if h in seen:
                continue
            seen.add(h)
            unique.append(c)

        if len(unique) < len(chunks):
            logger.debug(
                "TokenManager.deduplicate_chunks: %d → %d chunks",
                len(chunks), len(unique),
            )

        return unique

    # ------------------------------------------------------------------
    # Smart truncation
    # ------------------------------------------------------------------

    def truncate_text(
        self,
        text:       str,
        max_tokens: int,
        strategy:   str = "end",
    ) -> str:
        """
        Truncate text to fit *max_tokens*.

        Parameters
        ----------
        text : str
        max_tokens : int
        strategy : str
            "end"      → keep start, truncate end
            "start"    → keep end, truncate start
            "balanced" → keep start + end, cut middle

        Returns
        -------
        str
            Truncated text (may include "..." marker).
        """
        count = self.count_tokens(text)
        if count <= max_tokens:
            return text

        if strategy == "start":
            return self._truncate_from_start(text, max_tokens)
        elif strategy == "balanced":
            return self._truncate_balanced(text, max_tokens)
        else:  # end
            return self._truncate_from_end(text, max_tokens)

    def _truncate_from_end(self, text: str, max_tokens: int) -> str:
        """Keep start, cut end."""
        # Binary search for the right cutoff
        words = text.split()
        low, high = 0, len(words)

        while low < high:
            mid = (low + high + 1) // 2
            candidate = " ".join(words[:mid]) + "..."
            if self.count_tokens(candidate) <= max_tokens:
                low = mid
            else:
                high = mid - 1

        if low == 0:
            return "..."
        return " ".join(words[:low]) + "..."

    def _truncate_from_start(self, text: str, max_tokens: int) -> str:
        """Keep end, cut start."""
        words = text.split()
        low, high = 0, len(words)

        while low < high:
            mid = (low + high + 1) // 2
            candidate = "..." + " ".join(words[-mid:])
            if self.count_tokens(candidate) <= max_tokens:
                low = mid
            else:
                high = mid - 1

        if low == 0:
            return "..."
        return "..." + " ".join(words[-low:])

    def _truncate_balanced(self, text: str, max_tokens: int) -> str:
        """Keep start + end, cut middle."""
        # Reserve tokens for "..." marker
        marker_tokens = 5
        budget = max_tokens - marker_tokens
        if budget <= 0:
            return "..."

        half = budget // 2
        start = self.truncate_text(text, half, strategy="end").rstrip(".")
        end   = self.truncate_text(text, half, strategy="start").lstrip(".")

        return f"{start} [...] {end}"

    # ------------------------------------------------------------------
    # Sliding window
    # ------------------------------------------------------------------

    def sliding_window(
        self,
        chunks:      List[Dict[str, Any]],
        window_size: int = 50,
        overlap:     int = 10,
    ) -> Iterator[List[Dict[str, Any]]]:
        """
        Yield overlapping windows of *window_size* chunks with *overlap*.

        Useful for processing very long transcripts in segments.

        Parameters
        ----------
        chunks : list of dict
        window_size : int
            Number of chunks per window.
        overlap : int
            How many chunks to carry over between windows.

        Yields
        ------
        list of dict
            Each window is a sublist of *chunks*.
        """
        if window_size <= 0:
            return

        step = max(1, window_size - overlap)
        for i in range(0, len(chunks), step):
            window = chunks[i : i + window_size]
            if not window:
                break
            yield window

    # ------------------------------------------------------------------
    # Tokenizer loading (lazy)
    # ------------------------------------------------------------------

    def _get_tokenizer(self):
        """Lazy-load tiktoken encoder."""
        if self._tokenizer is not None:
            return self._tokenizer

        try:
            import tiktoken
        except ImportError:
            raise RuntimeError(
                "tiktoken not installed. Run: pip install tiktoken"
            )

        # Try model-specific encoding first
        try:
            self._tokenizer = tiktoken.encoding_for_model(self.model)
            self._encoding_name = self._tokenizer.name
            logger.debug("TokenManager: loaded tiktoken encoding=%s", self._encoding_name)
        except KeyError:
            # Fallback to cl100k_base (GPT-4 compatible)
            self._tokenizer = tiktoken.get_encoding("cl100k_base")
            self._encoding_name = "cl100k_base"
            logger.warning(
                "TokenManager: model '%s' not found in tiktoken, using cl100k_base",
                self.model,
            )

        return self._tokenizer


# ---------------------------------------------------------------------------
# Internal pruning strategies
# ---------------------------------------------------------------------------

def _prune_top_scored(chunks: List[Dict[str, Any]], max_tokens: int) -> List[Dict[str, Any]]:
    """Keep highest-scored chunks until budget exhausted."""
    sorted_chunks = sorted(chunks, key=lambda c: c.get("score", 0.0), reverse=True)
    result: List[Dict[str, Any]] = []
    total = 0

    for c in sorted_chunks:
        cnt = c.get("_token_count", 0)
        if total + cnt > max_tokens:
            break
        result.append(c)
        total += cnt

    # Restore original order (by chunk_id or index)
    result.sort(key=lambda c: c.get("chunk_id", 0))
    return result


def _prune_sequential(chunks: List[Dict[str, Any]], max_tokens: int) -> List[Dict[str, Any]]:
    """Keep chunks in order until budget exhausted."""
    result: List[Dict[str, Any]] = []
    total = 0

    for c in chunks:
        cnt = c.get("_token_count", 0)
        if total + cnt > max_tokens:
            break
        result.append(c)
        total += cnt

    return result


def _prune_balanced(chunks: List[Dict[str, Any]], max_tokens: int) -> List[Dict[str, Any]]:
    """Keep start + end chunks, drop middle if needed."""
    if len(chunks) <= 2:
        return _prune_sequential(chunks, max_tokens)

    budget = max_tokens // 2
    start_result: List[Dict[str, Any]] = []
    end_result:   List[Dict[str, Any]] = []

    # Start half
    total = 0
    for c in chunks:
        cnt = c.get("_token_count", 0)
        if total + cnt > budget:
            break
        start_result.append(c)
        total += cnt

    # End half
    total = 0
    for c in reversed(chunks):
        cnt = c.get("_token_count", 0)
        if total + cnt > budget:
            break
        end_result.insert(0, c)
        total += cnt

    # Merge (avoid overlap)
    seen_ids = {c.get("chunk_id") for c in start_result}
    for c in end_result:
        if c.get("chunk_id") not in seen_ids:
            start_result.append(c)

    return start_result


def _estimate_tokens(text: str) -> int:
    """Fallback token estimator: word_count * 1.3."""
    return int(len(text.split()) * 1.3)


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------

token_manager = TokenManager()
