"""
backend/services/ai/chunking.py

Semantic Chunking Engine — Phase 3 Module 2.

Converts a processed transcript (list of SpeakerTranscriptSegment or
CleanedParagraph objects) into a flat list of ChunkRecord dicts ready
to be persisted via MeetingChunkRepository.

Design
------
The chunker works sentence-by-sentence inside each speaker paragraph.
When a paragraph's accumulated text exceeds CHUNK_TOKENS it is flushed
as a chunk, retaining CHUNK_OVERLAP_TOKENS of trailing text so that
context is not lost at chunk boundaries.

Why sentence-aware?
  A hard character-count split can cut a sentence in the middle, which
  hurts embedding quality. We split on sentence boundaries (using a
  lightweight regex) so every chunk contains only whole sentences.

Output shape — list of dicts matching MeetingChunk fields:
    {
        "chunk_index":   int,          # 0-based position in meeting
        "text":          str,          # chunk text (whole sentences)
        "speaker":       str | None,   # dominant speaker in window
        "start_time":    float | None, # earliest start_seconds in window
        "end_time":      float | None, # latest end_seconds in window
        "chunk_metadata": dict,        # sentence_count, word_count, …
    }

Public API
----------
    chunker = SemanticChunker()
    chunks = chunker.chunk(paragraphs)
    chunks = SemanticChunker.from_settings().chunk(paragraphs)
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Sequence, Union

from backend.config import settings
from backend.services.ai.models import CleanedParagraph, SpeakerTranscriptSegment

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Type alias for the input paragraphs — both pipeline DTOs are accepted
# ---------------------------------------------------------------------------
_Paragraph = Union[CleanedParagraph, SpeakerTranscriptSegment]

# ---------------------------------------------------------------------------
# Internal sentence splitter — handles common abbreviations + ellipsis
# ---------------------------------------------------------------------------
_SENTENCE_END = re.compile(
    r"(?<!\w\.\w.)(?<![A-Z][a-z]\.)(?<=\.|\?|!)\s+",
    re.UNICODE,
)


def _split_sentences(text: str) -> List[str]:
    """Split *text* into a list of sentence strings (may be length-1)."""
    text = text.strip()
    if not text:
        return []
    parts = _SENTENCE_END.split(text)
    return [p.strip() for p in parts if p.strip()]


def _count_words(text: str) -> int:
    return len(text.split())


# ---------------------------------------------------------------------------
# Internal accumulator for a single chunk being built
# ---------------------------------------------------------------------------
@dataclass
class _ChunkBuffer:
    sentences:   List[str]       = field(default_factory=list)
    speakers:    List[str]       = field(default_factory=list)
    start_times: List[float]     = field(default_factory=list)
    end_times:   List[float]     = field(default_factory=list)

    def word_count(self) -> int:
        return sum(_count_words(s) for s in self.sentences)

    def text(self) -> str:
        return " ".join(self.sentences)

    def is_empty(self) -> bool:
        return len(self.sentences) == 0

    def dominant_speaker(self) -> Optional[str]:
        """Return the speaker label that appears most in this window."""
        if not self.speakers:
            return None
        return max(set(self.speakers), key=self.speakers.count)

    def start_time(self) -> Optional[float]:
        return min(self.start_times) if self.start_times else None

    def end_time(self) -> Optional[float]:
        return max(self.end_times) if self.end_times else None

    def flush_overlap(self, overlap_words: int) -> "_ChunkBuffer":
        """
        Return a new buffer pre-seeded with the last *overlap_words* of
        this buffer's sentences. Used to carry context across chunk boundaries.
        """
        new_buf = _ChunkBuffer()
        # Carry sentences from the tail until we have enough overlap words
        carried: List[str] = []
        carried_words = 0
        for sent in reversed(self.sentences):
            w = _count_words(sent)
            if carried_words + w > overlap_words and carried:
                break
            carried.insert(0, sent)
            carried_words += w
            # Mirror speaker/timing for carried sentences
            idx = self.sentences.index(sent)
            if idx < len(self.speakers):
                new_buf.speakers.insert(0, self.speakers[idx])
            if idx < len(self.start_times):
                new_buf.start_times.insert(0, self.start_times[idx])
            if idx < len(self.end_times):
                new_buf.end_times.insert(0, self.end_times[idx])
        new_buf.sentences = carried
        return new_buf


# ---------------------------------------------------------------------------
# ChunkRecord — the output type of this module
# ---------------------------------------------------------------------------
@dataclass
class ChunkRecord:
    """
    A single semantic chunk ready for persistence via MeetingChunkRepository.

    Fields map 1-to-1 onto the meeting_chunks table columns.
    """
    chunk_index:    int
    text:           str
    speaker:        Optional[str]
    start_time:     Optional[float]
    end_time:       Optional[float]
    chunk_metadata: Dict[str, Any]

    def to_dict(self) -> Dict[str, Any]:
        return {
            "chunk_index":    self.chunk_index,
            "text":           self.text,
            "speaker":        self.speaker,
            "start_time":     self.start_time,
            "end_time":       self.end_time,
            "chunk_metadata": self.chunk_metadata,
        }


# ---------------------------------------------------------------------------
# Main class
# ---------------------------------------------------------------------------
class SemanticChunker:
    """
    Sentence-aware sliding-window chunker.

    Parameters
    ----------
    chunk_size_words : int
        Target number of words per chunk. Chunks may slightly exceed this
        if the last sentence that fits is long. Default: 120.
    overlap_words : int
        Number of words carried over from the previous chunk to maintain
        cross-chunk context. Default: 20.
    min_chunk_words : int
        Chunks smaller than this are merged into the next chunk or kept
        as the final chunk if there is nothing to merge with. Default: 15.
    """

    DEFAULT_CHUNK_SIZE  = 120
    DEFAULT_OVERLAP     = 20
    DEFAULT_MIN_WORDS   = 15

    def __init__(
        self,
        chunk_size_words: int = DEFAULT_CHUNK_SIZE,
        overlap_words: int = DEFAULT_OVERLAP,
        min_chunk_words: int = DEFAULT_MIN_WORDS,
    ) -> None:
        self.chunk_size_words = max(1, chunk_size_words)
        self.overlap_words    = max(0, overlap_words)
        self.min_chunk_words  = max(1, min_chunk_words)
        logger.debug(
            "SemanticChunker(chunk_size=%d, overlap=%d, min=%d)",
            self.chunk_size_words, self.overlap_words, self.min_chunk_words,
        )

    @classmethod
    def from_settings(cls) -> "SemanticChunker":
        """Construct from environment-driven settings."""
        return cls(
            chunk_size_words=getattr(settings, "CHUNK_SIZE_WORDS", cls.DEFAULT_CHUNK_SIZE),
            overlap_words=getattr(settings, "CHUNK_OVERLAP_WORDS", cls.DEFAULT_OVERLAP),
            min_chunk_words=getattr(settings, "CHUNK_MIN_WORDS", cls.DEFAULT_MIN_WORDS),
        )

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def chunk(self, paragraphs: Sequence[_Paragraph]) -> List[ChunkRecord]:
        """
        Convert a sequence of transcript paragraphs into ChunkRecord objects.

        Parameters
        ----------
        paragraphs : sequence of CleanedParagraph or SpeakerTranscriptSegment
            Ordered transcript segments from the pipeline.

        Returns
        -------
        List[ChunkRecord]
            Zero-based indexed chunks in chronological order.
        """
        if not paragraphs:
            logger.warning("SemanticChunker.chunk() called with empty paragraphs")
            return []

        buf    = _ChunkBuffer()
        chunks: List[ChunkRecord] = []

        for para in paragraphs:
            speaker, text, start_s, end_s = self._extract_para_fields(para)
            sentences = _split_sentences(text)

            for sent in sentences:
                sent_words = _count_words(sent)
                # If a single sentence already exceeds chunk size, emit it alone
                if sent_words >= self.chunk_size_words:
                    if not buf.is_empty():
                        chunks.append(self._flush(buf, len(chunks)))
                        buf = buf.flush_overlap(self.overlap_words)
                    buf.sentences.append(sent)
                    buf.speakers.append(speaker or "Unknown")
                    if start_s is not None:
                        buf.start_times.append(start_s)
                    if end_s is not None:
                        buf.end_times.append(end_s)
                    chunks.append(self._flush(buf, len(chunks)))
                    buf = buf.flush_overlap(self.overlap_words)
                    continue

                # Would adding this sentence exceed the chunk size?
                if buf.word_count() + sent_words > self.chunk_size_words:
                    if not buf.is_empty():
                        chunks.append(self._flush(buf, len(chunks)))
                        buf = buf.flush_overlap(self.overlap_words)

                buf.sentences.append(sent)
                buf.speakers.append(speaker or "Unknown")
                if start_s is not None:
                    buf.start_times.append(start_s)
                if end_s is not None:
                    buf.end_times.append(end_s)

        # Flush remaining sentences
        if not buf.is_empty():
            # If the tail is too small, merge into the previous chunk
            if chunks and buf.word_count() < self.min_chunk_words:
                last = chunks[-1]
                merged_text = last.text + " " + buf.text()
                merged_meta = dict(last.chunk_metadata)
                merged_meta["word_count"]     = _count_words(merged_text)
                merged_meta["sentence_count"] = (
                    merged_meta.get("sentence_count", 0)
                    + len(buf.sentences)
                )
                merged_meta["merged_tail"] = True
                chunks[-1] = ChunkRecord(
                    chunk_index=last.chunk_index,
                    text=merged_text,
                    speaker=last.speaker,
                    start_time=last.start_time,
                    end_time=buf.end_time() or last.end_time,
                    chunk_metadata=merged_meta,
                )
            else:
                chunks.append(self._flush(buf, len(chunks)))

        logger.info(
            "SemanticChunker produced %d chunks from %d paragraphs",
            len(chunks), len(paragraphs),
        )
        return chunks

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _extract_para_fields(
        para: _Paragraph,
    ) -> tuple[Optional[str], str, Optional[float], Optional[float]]:
        """
        Normalise both CleanedParagraph and SpeakerTranscriptSegment to a
        common (speaker, text, start_seconds, end_seconds) tuple.
        """
        if isinstance(para, CleanedParagraph):
            return (
                para.speaker,
                para.paragraph,
                para.start_seconds,
                para.end_seconds,
            )
        # SpeakerTranscriptSegment
        return (
            para.speaker,
            para.text,
            para.start,
            para.end,
        )

    def _flush(self, buf: _ChunkBuffer, index: int) -> ChunkRecord:
        """Materialise *buf* into a ChunkRecord and reset the accumulator."""
        text = buf.text()
        return ChunkRecord(
            chunk_index=index,
            text=text,
            speaker=buf.dominant_speaker(),
            start_time=buf.start_time(),
            end_time=buf.end_time(),
            chunk_metadata={
                "word_count":     _count_words(text),
                "sentence_count": len(buf.sentences),
                "speakers":       list(dict.fromkeys(buf.speakers)),  # ordered unique
            },
        )
