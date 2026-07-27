"""
backend/services/rag/context_builder.py

Context Builder — Phase 3 Module 8.

Takes a ranked list of SimilarChunk objects from the Retriever and builds
a single context string to be injected into the LLM prompt.

Pipeline inside build()
-----------------------
    1. Deduplicate — drop chunks with identical text.
    2. Sort chronologically by (start_time, chunk_index).
    3. Trim to token budget — drop lowest-scoring chunks until the
       serialised context fits within MAX_CONTEXT_TOKENS.
    4. Format — each chunk is rendered as a labelled block:
           [Speaker / HH:MM:SS – HH:MM:SS]
           <text>
    5. Return the final string.

Token estimation uses a simple word-count heuristic (1 token ≈ 0.75 words)
so no tokenizer dependency is needed.

Public API
----------
    cb = ContextBuilder()
    ctx: str = cb.build(chunks)

    # Inspect what was included
    ctx, included = cb.build_with_metadata(chunks)
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import List, Optional, Tuple

from backend.config import settings
from backend.services.rag.vector_store import SimilarChunk

logger = logging.getLogger(__name__)

# Words-per-token ratio for the budget estimator.
# GPT-family models average ~0.75 words/token; a conservative 0.6
# avoids exceeding the context window.
_WORDS_PER_TOKEN = 0.6


def _estimate_tokens(text: str) -> int:
    """Estimate the token count of *text* without a full tokenizer."""
    return max(1, int(len(text.split()) / _WORDS_PER_TOKEN))


def _seconds_to_hms(seconds: Optional[float]) -> str:
    if seconds is None:
        return "?"
    total = int(seconds)
    h = total // 3600
    m = (total % 3600) // 60
    s = total % 60
    return f"{h:02d}:{m:02d}:{s:02d}"


@dataclass
class BuiltContext:
    """Output of ContextBuilder.build_with_metadata()."""
    context_text: str
    included_chunks: List[SimilarChunk]
    token_estimate: int
    dropped_count:  int


class ContextBuilder:
    """
    Assembles retrieved chunks into a single context string for the LLM.

    Parameters
    ----------
    max_tokens : int
        Maximum estimated tokens allowed in the output context string.
        Defaults to settings.RAG_MAX_CONTEXT_TOKENS.
    """

    def __init__(self, max_tokens: Optional[int] = None) -> None:
        self.max_tokens = max_tokens or settings.RAG_MAX_CONTEXT_TOKENS

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def build(self, chunks: List[SimilarChunk]) -> str:
        """Return just the context string."""
        return self.build_with_metadata(chunks).context_text

    def build_with_metadata(self, chunks: List[SimilarChunk]) -> BuiltContext:
        """
        Build the context string and return it along with metadata.

        Returns
        -------
        BuiltContext
            .context_text    — the formatted string to inject into the prompt.
            .included_chunks — deduplicated, sorted chunks that fit the budget.
            .token_estimate  — estimated token count of context_text.
            .dropped_count   — chunks removed during dedup or budget trimming.
        """
        if not chunks:
            return BuiltContext(
                context_text="",
                included_chunks=[],
                token_estimate=0,
                dropped_count=0,
            )

        original_count = len(chunks)

        # 1. Deduplicate by text content
        seen_texts: set[str] = set()
        unique: List[SimilarChunk] = []
        for c in chunks:
            key = c.text.strip().lower()
            if key not in seen_texts:
                seen_texts.add(key)
                unique.append(c)

        # 2. Sort chronologically:  start_time ASC, then chunk_index ASC
        unique.sort(key=lambda c: (
            float("inf") if c.start_time is None else c.start_time,
            c.chunk_index,
        ))

        # 3. Trim to token budget (remove from the end — lowest-relevance
        #    after chronological sort keeps the best-scoring ones nearest
        #    the question context).  We score-sort first to know which to
        #    drop, then re-sort chronologically for the final output.
        scored = sorted(unique, key=lambda c: c.score, reverse=True)
        budget = self.max_tokens
        kept: List[SimilarChunk] = []
        for chunk in scored:
            block_tokens = _estimate_tokens(self._format_chunk(chunk))
            if block_tokens > budget:
                continue                 # single oversized chunk — skip
            budget -= block_tokens
            kept.append(chunk)

        # Re-sort kept chunks chronologically for natural reading order
        kept.sort(key=lambda c: (
            float("inf") if c.start_time is None else c.start_time,
            c.chunk_index,
        ))

        dropped = original_count - len(kept)

        # 4. Format
        blocks = [self._format_chunk(c) for c in kept]
        context_text = "\n\n".join(blocks)
        token_estimate = _estimate_tokens(context_text)

        logger.debug(
            "ContextBuilder: %d chunks in → %d kept, %d dropped, ~%d tokens",
            original_count, len(kept), dropped, token_estimate,
        )

        return BuiltContext(
            context_text=context_text,
            included_chunks=kept,
            token_estimate=token_estimate,
            dropped_count=dropped,
        )

    # ------------------------------------------------------------------
    # Formatting
    # ------------------------------------------------------------------

    def _format_chunk(self, chunk: SimilarChunk) -> str:
        """
        Render a single chunk as a labelled block:

            [Speaker Name / 00:01:23 – 00:02:45]
            The actual transcript text goes here.
        """
        speaker  = chunk.speaker or "Unknown Speaker"
        start    = _seconds_to_hms(chunk.start_time)
        end      = _seconds_to_hms(chunk.end_time)
        header   = f"[{speaker} / {start} – {end}]"
        return f"{header}\n{chunk.text.strip()}"
