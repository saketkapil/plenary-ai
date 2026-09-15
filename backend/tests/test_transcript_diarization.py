"""
test_transcript_diarization.py

Unit tests for transcription and diarization services:
- Speaker assignment via max-overlap
- Post-merge consecutive speaker turn smoothing
- Fallback handling when overlap is zero
"""

import pytest
from backend.services.ai.models import (
    DiarizationResult,
    SpeakerSegment,
    TranscriptionResult,
    TranscriptSegment,
)
from backend.services.ai.diarization import SpeakerDiarizationService


def test_diarization_merge_smoothing():
    """Verify that consecutive segments assigned to the same speaker are merged."""
    svc = SpeakerDiarizationService()

    # Create diarization with Speaker 1 for first 10s, Speaker 2 for next 10s
    dz_result = DiarizationResult(
        num_speakers=2,
        segments=[
            SpeakerSegment(speaker="Speaker 1", start=0.0, end=10.0),
            SpeakerSegment(speaker="Speaker 2", start=10.0, end=20.0),
        ],
    )

    # 3 Whisper segments: first two fall in Speaker 1's window, third in Speaker 2's
    tx_result = TranscriptionResult(
        raw_text="Hello world. How are you? I am fine.",
        language="en",
        duration_seconds=20.0,
        segments=[
            TranscriptSegment(text="Hello world.", start=0.5, end=4.0, confidence=0.9),
            TranscriptSegment(text="How are you?", start=4.5, end=9.0, confidence=0.85),
            TranscriptSegment(text="I am fine.", start=11.0, end=15.0, confidence=0.92),
        ],
    )

    merged = svc.merge_with_transcript(dz_result, tx_result)

    # The first two segments should be merged into one continuous Speaker 1 segment
    assert len(merged) == 2
    assert merged[0].speaker == "Speaker 1"
    assert merged[0].text == "Hello world. How are you?"
    assert merged[0].start == 0.5
    assert merged[0].end == 9.0

    assert merged[1].speaker == "Speaker 2"
    assert merged[1].text == "I am fine."
    assert merged[1].start == 11.0
    assert merged[1].end == 15.0


def test_diarization_fallback_without_overlap():
    """Verify fallback to nearest proximity when there is no direct overlap."""
    svc = SpeakerDiarizationService()

    dz_result = DiarizationResult(
        num_speakers=1,
        segments=[
            SpeakerSegment(speaker="Speaker 1", start=5.0, end=10.0),
        ],
    )

    # Whisper segment ends before diarization starts
    tx_result = TranscriptionResult(
        raw_text="Early text.",
        language="en",
        duration_seconds=10.0,
        segments=[
            TranscriptSegment(text="Early text.", start=1.0, end=3.0, confidence=0.88),
        ],
    )

    merged = svc.merge_with_transcript(dz_result, tx_result)
    assert len(merged) == 1
    assert merged[0].speaker == "Speaker 1"
    assert merged[0].text == "Early text."
