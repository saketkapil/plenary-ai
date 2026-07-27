"""
backend/services/ai/transcript_processor.py

Transcript cleaning and paragraph generation module.

Responsibilities:
- Remove filler words (uh, um, you know, like, …)
- Collapse repeated words ("the the" → "the")
- Capitalise sentence starts
- Group consecutive same-speaker segments into paragraphs
- Align paragraph boundaries to speaker turns
- Return both a clean plain-text string and a list of CleanedParagraph objects

Public API:
    processor = TranscriptProcessor()
    result: TranscriptProcessingResult = processor.process(speaker_segments)
"""

from __future__ import annotations

import logging
import re
from typing import List

from backend.services.ai.models import (
    CleanedParagraph,
    SpeakerTranscriptSegment,
    TranscriptProcessingResult,
)
from backend.services.ai.utils import seconds_to_hhmmss, timed_stage

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Filler word patterns
# ---------------------------------------------------------------------------

_FILLER_WORDS = [
    r"\buh+\b",
    r"\bum+\b",
    r"\buhm+\b",
    r"\byou know\b",
    r"\bI mean\b",
    r"\blike\b(?=\s+(?:I|we|they|he|she|it|the|a|an)\b)",  # "like" as discourse marker
    r"\bso\b(?=\s*,)",          # "so," at the start of a thought
    r"\bbasically\b",
    r"\bactually\b",
    r"\bright\?\s*",            # "right?" as a tag question
    r"\bokay so\b",
    r"\balright so\b",
    r"\bkind of\b",
    r"\bsort of\b",
    r"\byeah\b",
    r"\byep\b",
    r"\bnah\b",
    r"\bmm-?hmm\b",
    r"\bhmm\b",
    r"\bwhatever\b(?=\s*,)",
]

_FILLER_RE = re.compile(
    "|".join(_FILLER_WORDS),
    flags=re.IGNORECASE,
)

# Repeated-word pattern: "the the" → "the", "going going going" → "going"
_REPEATED_WORD_RE = re.compile(
    r"\b(\w+)(?:\s+\1\b)+",
    flags=re.IGNORECASE,
)

# Multiple whitespace → single space
_MULTI_SPACE_RE = re.compile(r"\s{2,}")

# Sentence-ending punctuation for capitalisation
_SENTENCE_END_RE = re.compile(r"([.!?]\s+)([a-z])")

# Maximum gap (seconds) between same-speaker segments before starting a new
# paragraph.  A pause longer than this triggers a paragraph break even within
# one speaker's turn.
_PARAGRAPH_GAP_SECONDS = 4.0

# Minimum words before grouping short tailing segments into the previous para
_MIN_PARA_WORDS = 3


class TranscriptProcessor:
    """
    Cleans raw speaker-attributed transcript segments and groups them into
    readable paragraphs.

    Processing steps (per segment text):
        1. Strip filler words
        2. Collapse repeated words
        3. Normalise whitespace
        4. Capitalise first letter

    Paragraph grouping:
        - Consecutive segments from the same speaker are merged
        - A new paragraph starts when the speaker changes OR a long pause
          (> _PARAGRAPH_GAP_SECONDS) occurs within one speaker's turn
    """

    def process(
        self, speaker_segments: List[SpeakerTranscriptSegment]
    ) -> TranscriptProcessingResult:
        """
        Clean and group *speaker_segments* into paragraphs.

        Parameters
        ----------
        speaker_segments : list[SpeakerTranscriptSegment]
            Output from SpeakerDiarizationService.merge_with_transcript().

        Returns
        -------
        TranscriptProcessingResult
        """
        with timed_stage("transcript_processing"):
            if not speaker_segments:
                return TranscriptProcessingResult(paragraphs=[], clean_text="")

            # Step 1 – clean each segment's text
            cleaned = self._clean_segments(speaker_segments)

            # Step 2 – group into paragraphs
            paragraphs = self._group_into_paragraphs(cleaned)

            # Step 3 – build full clean text
            clean_text = self._build_clean_text(paragraphs)

            logger.info(
                "Transcript processing complete — %d segments → %d paragraphs",
                len(speaker_segments), len(paragraphs),
            )

            return TranscriptProcessingResult(
                paragraphs=paragraphs,
                clean_text=clean_text,
            )

    # ------------------------------------------------------------------
    # Step 1 – per-segment cleaning
    # ------------------------------------------------------------------

    def _clean_segments(
        self, segments: List[SpeakerTranscriptSegment]
    ) -> List[SpeakerTranscriptSegment]:
        """Return a new list of segments with cleaned text."""
        result = []
        for seg in segments:
            clean = self._clean_text(seg.text)
            if not clean.strip():
                # Drop segments that become empty after cleaning
                continue
            result.append(
                SpeakerTranscriptSegment(
                    speaker=seg.speaker,
                    start=seg.start,
                    end=seg.end,
                    text=clean,
                    confidence=seg.confidence,
                )
            )
        return result

    @staticmethod
    def _clean_text(text: str) -> str:
        """Apply all text-cleaning transformations to a single string."""
        # 1 – remove filler words
        text = _FILLER_RE.sub("", text)

        # 2 – collapse repeated words ("going going" → "going")
        text = _REPEATED_WORD_RE.sub(r"\1", text)

        # 3 – normalise whitespace
        text = _MULTI_SPACE_RE.sub(" ", text).strip()

        # 4 – fix spacing around punctuation (", ," → ",")
        text = re.sub(r"\s+([,;:.!?])", r"\1", text)

        # 5 – capitalise first letter of the segment
        if text:
            text = text[0].upper() + text[1:]

        # 6 – ensure proper sentence capitalisation within the segment
        text = _SENTENCE_END_RE.sub(
            lambda m: m.group(1) + m.group(2).upper(), text
        )

        return text

    # ------------------------------------------------------------------
    # Step 2 – paragraph grouping
    # ------------------------------------------------------------------

    def _group_into_paragraphs(
        self, segments: List[SpeakerTranscriptSegment]
    ) -> List[CleanedParagraph]:
        """
        Merge consecutive same-speaker segments into CleanedParagraph objects.

        A new paragraph is started when:
        - The speaker changes
        - The gap between consecutive segments exceeds _PARAGRAPH_GAP_SECONDS
        """
        if not segments:
            return []

        paragraphs: List[CleanedParagraph] = []

        # Buffer for the current paragraph being assembled
        current_speaker = segments[0].speaker
        current_start = segments[0].start
        current_end = segments[0].end
        buffer: List[str] = [segments[0].text]
        confidences: List[float] = [segments[0].confidence]
        prev_end = segments[0].end

        for seg in segments[1:]:
            gap = seg.start - prev_end
            speaker_changed = seg.speaker != current_speaker
            long_pause = gap > _PARAGRAPH_GAP_SECONDS

            if speaker_changed or long_pause:
                # Flush the current paragraph
                paragraphs.append(
                    self._build_paragraph(
                        current_speaker,
                        current_start,
                        current_end,
                        buffer,
                        confidences,
                    )
                )
                # Start a new paragraph
                current_speaker = seg.speaker
                current_start = seg.start
                current_end = seg.end
                buffer = [seg.text]
                confidences = [seg.confidence]
            else:
                # Extend the current paragraph
                buffer.append(seg.text)
                confidences.append(seg.confidence)
                current_end = seg.end

            prev_end = seg.end

        # Flush the final paragraph
        if buffer:
            paragraphs.append(
                self._build_paragraph(
                    current_speaker,
                    current_start,
                    current_end,
                    buffer,
                    confidences,
                )
            )

        # Post-process: absorb very short dangling tails into the previous
        # paragraph when the speaker is the same
        paragraphs = self._absorb_short_paragraphs(paragraphs)

        return paragraphs

    @staticmethod
    def _build_paragraph(
        speaker: str,
        start: float,
        end: float,
        text_parts: List[str],
        confidences: List[float],
    ) -> CleanedParagraph:
        """Assemble a CleanedParagraph from buffered segments."""
        paragraph_text = " ".join(text_parts)

        # Ensure the paragraph ends with punctuation
        if paragraph_text and paragraph_text[-1] not in ".!?":
            paragraph_text += "."

        return CleanedParagraph(
            speaker=speaker,
            start=seconds_to_hhmmss(start),
            end=seconds_to_hhmmss(end),
            start_seconds=start,
            end_seconds=end,
            paragraph=paragraph_text,
        )

    @staticmethod
    def _absorb_short_paragraphs(
        paragraphs: List[CleanedParagraph],
    ) -> List[CleanedParagraph]:
        """
        Merge paragraphs that are very short (< _MIN_PARA_WORDS) into the
        adjacent paragraph when the speaker is the same, to avoid fragmented
        output.
        """
        if len(paragraphs) <= 1:
            return paragraphs

        result: List[CleanedParagraph] = [paragraphs[0]]
        for para in paragraphs[1:]:
            prev = result[-1]
            word_count = len(para.paragraph.split())

            if (
                word_count < _MIN_PARA_WORDS
                and para.speaker == prev.speaker
            ):
                # Merge into previous
                merged_text = prev.paragraph.rstrip(".")
                if merged_text:
                    merged_text += " " + para.paragraph
                else:
                    merged_text = para.paragraph

                result[-1] = CleanedParagraph(
                    speaker=prev.speaker,
                    start=prev.start,
                    end=para.end,
                    start_seconds=prev.start_seconds,
                    end_seconds=para.end_seconds,
                    paragraph=merged_text,
                )
            else:
                result.append(para)

        return result

    # ------------------------------------------------------------------
    # Step 3 – build full text
    # ------------------------------------------------------------------

    @staticmethod
    def _build_clean_text(paragraphs: List[CleanedParagraph]) -> str:
        """
        Concatenate all paragraphs into a single readable transcript string,
        prefixed with speaker labels.
        """
        parts: List[str] = []
        for para in paragraphs:
            parts.append(f"{para.speaker}: {para.paragraph}")
        return "\n\n".join(parts)
