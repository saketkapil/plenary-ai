"""
backend/services/ai/models.py

Pydantic data models shared across all AI pipeline modules.

These are internal data-transfer objects — they never touch the HTTP layer
directly. Every pipeline stage consumes and produces these types, making
each module independently testable and swappable.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Audio Preprocessing
# ---------------------------------------------------------------------------

class AudioSegment(BaseModel):
    """A single time-bounded audio chunk produced by the preprocessor."""
    index: int = Field(..., description="Zero-based segment index")
    path: str = Field(..., description="Absolute path to the WAV segment file")
    start_seconds: float = Field(..., description="Start offset in the original audio (seconds)")
    end_seconds: float = Field(..., description="End offset in the original audio (seconds)")
    duration_seconds: float = Field(..., description="Segment duration in seconds")


class PreprocessingResult(BaseModel):
    """Output of AudioPreprocessor.process()."""
    original_path: str = Field(..., description="Path to the source file downloaded from storage")
    processed_path: str = Field(..., description="Path to the normalised mono 16 kHz WAV")
    normalised_path: Optional[str] = Field(
        None,
        description="Path to loudness-normalised WAV before noise reduction (optimal for speaker diarization)",
    )
    diarization_path: Optional[str] = Field(
        None,
        description=(
            "Path to audio preprocessed specifically for speaker diarization. "
            "Applies conservative highpass, FFT noise reduction, room-resonance EQ, "
            "reverb-tail gating, and EBU R128 loudness normalization so distant "
            "room participants have comparable energy to the near-mic speaker. "
            "The original and Whisper-transcription paths are untouched."
        ),
    )
    segments: List[AudioSegment] = Field(
        default_factory=list,
        description="Non-empty only when the audio was split into chunks",
    )
    duration_seconds: float = Field(..., description="Total audio duration in seconds")
    sample_rate: int = Field(..., description="Sample rate of the processed WAV (should be 16000)")
    channels: int = Field(1, description="Number of channels (always 1 — mono)")


# ---------------------------------------------------------------------------
# Speech Recognition (Transcription)
# ---------------------------------------------------------------------------

class TranscriptSegment(BaseModel):
    """One time-stamped utterance returned by Whisper."""
    start: float = Field(..., description="Start time in seconds")
    end: float = Field(..., description="End time in seconds")
    text: str = Field(..., description="Recognised text for this segment")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Average token log-probability mapped to [0,1]")
    words: List[Dict[str, Any]] = Field(
        default_factory=list,
        description="Word-level timestamps [{word, start, end, probability}]",
    )


class TranscriptionResult(BaseModel):
    """Output of TranscriptionService.transcribe()."""
    segments: List[TranscriptSegment] = Field(default_factory=list)
    language: str = Field(..., description="BCP-47 language code detected by Whisper (e.g. 'en')")
    duration_seconds: float = Field(..., description="Total audio duration consumed")
    raw_text: str = Field(..., description="Full transcript as a single string (all segments joined)")


# ---------------------------------------------------------------------------
# Speaker Diarization
# ---------------------------------------------------------------------------

class SpeakerSegment(BaseModel):
    """A contiguous time region attributed to one speaker."""
    speaker: str = Field(..., description="Speaker label, e.g. 'Speaker 1'")
    start: float = Field(..., description="Start time in seconds")
    end: float = Field(..., description="End time in seconds")


class DiarizationResult(BaseModel):
    """Output of SpeakerDiarizationService.diarize()."""
    segments: List[SpeakerSegment] = Field(default_factory=list)
    num_speakers: int = Field(..., description="Number of distinct speakers detected")


# ---------------------------------------------------------------------------
# Speaker-attributed transcript (Transcription ∩ Diarization)
# ---------------------------------------------------------------------------

class SpeakerTranscriptSegment(BaseModel):
    """
    A transcribed utterance with its speaker label attached.
    Produced by merging TranscriptionResult with DiarizationResult.
    """
    speaker: str
    start: float
    end: float
    text: str
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)


# ---------------------------------------------------------------------------
# OCR
# ---------------------------------------------------------------------------

class OCRFrame(BaseModel):
    """Text extracted from one video frame."""
    timestamp: str = Field(..., description="HH:MM:SS timestamp of the frame")
    timestamp_seconds: float = Field(..., description="Frame position in seconds")
    text: str = Field(..., description="All OCR text found in this frame")
    confidence: float = Field(
        default=0.0, ge=0.0, le=1.0,
        description="Average confidence across all detected text blocks",
    )


class OCRResult(BaseModel):
    """Output of OCRService.extract()."""
    frames: List[OCRFrame] = Field(default_factory=list)
    engine_used: str = Field(..., description="'paddleocr' or 'tesseract'")
    total_frames_sampled: int = Field(..., description="Number of frames examined")
    frames_with_text: int = Field(..., description="Number of frames where text was found")


# ---------------------------------------------------------------------------
# Transcript Processing (cleaning + paragraph generation)
# ---------------------------------------------------------------------------

class CleanedParagraph(BaseModel):
    """
    A speaker paragraph produced by TranscriptProcessor.
    This is the final structured unit stored in the DB.
    """
    speaker: str
    start: str = Field(..., description="HH:MM:SS start time")
    end: str = Field(..., description="HH:MM:SS end time")
    start_seconds: float
    end_seconds: float
    paragraph: str = Field(..., description="Cleaned, grammar-corrected paragraph text")


class TranscriptProcessingResult(BaseModel):
    """Output of TranscriptProcessor.process()."""
    paragraphs: List[CleanedParagraph] = Field(default_factory=list)
    clean_text: str = Field(..., description="Full clean transcript as a single string")


# ---------------------------------------------------------------------------
# Pipeline output
# ---------------------------------------------------------------------------

class PipelineResult(BaseModel):
    """
    Final structured output returned by MeetingProcessingPipeline.process_meeting().
    This is also what gets serialised and stored in the DB.
    """
    meeting_id: int
    duration: float = Field(..., description="Audio duration in seconds")
    language: str = Field(..., description="Detected language code")

    # Plain text views
    raw_transcript: str = Field(..., description="Unedited Whisper output")
    transcript: str = Field(..., description="Cleaned, readable transcript")

    # Structured JSON-serialisable views
    speaker_transcript: List[Dict[str, Any]] = Field(
        default_factory=list,
        description="List of {speaker, start, end, paragraph} objects",
    )
    ocr_results: List[Dict[str, Any]] = Field(
        default_factory=list,
        description="List of {timestamp, text} objects",
    )

    status: str = Field(default="COMPLETED")


# ---------------------------------------------------------------------------
# Pipeline stage progress
# ---------------------------------------------------------------------------

class StageProgress(BaseModel):
    """Internal progress marker emitted by each pipeline stage."""
    stage: str = Field(..., description="Stage name, e.g. 'transcription'")
    progress_pct: int = Field(..., ge=0, le=100, description="Overall pipeline progress 0–100")
    message: str = Field(default="", description="Human-readable status message")
