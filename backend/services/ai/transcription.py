"""
backend/services/ai/transcription.py

Speech-to-text module using faster-whisper.

Responsibilities:
- Load and cache the Whisper model (singleton per process)
- Transcribe a WAV file (or list of segments) into time-stamped text
- Return word-level and segment-level timestamps with confidence scores
- Auto-detect GPU; fall back to CPU transparently

Public API:
    service = TranscriptionService()
    result: TranscriptionResult = service.transcribe(audio_path)
"""

from __future__ import annotations

import logging
import math
from pathlib import Path
from typing import List, Optional

from backend.config import settings
from backend.services.ai.models import (
    AudioSegment,
    TranscriptSegment,
    TranscriptionResult,
)
from backend.services.ai.utils import resolve_device, timed_stage

logger = logging.getLogger(__name__)

# Module-level model cache — loaded once, reused for every request
_model_cache: Optional[object] = None


def _get_model() -> object:
    """
    Return the cached faster-whisper WhisperModel, loading it on first call.

    Thread safety: In a single-process FastAPI server (uvicorn with one
    worker) this is safe.  For multi-worker setups, each worker loads its
    own copy which is the standard practice.
    """
    global _model_cache
    if _model_cache is not None:
        return _model_cache

    from faster_whisper import WhisperModel  # type: ignore

    device = resolve_device()
    compute_type = settings.WHISPER_COMPUTE_TYPE

    # float16 only works on GPU; fall back to int8 on CPU
    if device == "cpu" and compute_type in {"float16", "int8_float16"}:
        logger.warning(
            "compute_type '%s' not supported on CPU — switching to 'int8'",
            compute_type,
        )
        compute_type = "int8"

    logger.info(
        "Loading Whisper model '%s' on %s with compute_type='%s'",
        settings.WHISPER_MODEL, device, compute_type,
    )

    try:
        _model_cache = WhisperModel(
            model_size_or_path=settings.WHISPER_MODEL,
            device=device,
            compute_type=compute_type,
            num_workers=settings.WHISPER_NUM_WORKERS,
            download_root=settings.AI_MODEL_CACHE_DIR or None,
        )
    except Exception as exc:
        if device == "cuda":
            logger.warning(
                "Failed to initialize WhisperModel on CUDA (%s). Attempting to clear VRAM and retry.",
                exc,
            )
            import gc
            gc.collect()
            import torch
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
            
            _model_cache = WhisperModel(
                model_size_or_path=settings.WHISPER_MODEL,
                device=device,
                compute_type=compute_type,
                num_workers=settings.WHISPER_NUM_WORKERS,
                download_root=settings.AI_MODEL_CACHE_DIR or None,
            )
        else:
            raise

    logger.info("Whisper model loaded successfully")
    return _model_cache


def unload_model() -> None:
    """Free the Whisper model from GPU memory."""
    global _model_cache
    if _model_cache is not None:
        logger.info("Unloading Whisper model from memory")
        del _model_cache
        _model_cache = None
        import torch
        if torch.cuda.is_available():
            torch.cuda.empty_cache()


class TranscriptionService:
    """
    Wraps faster-whisper to produce time-stamped transcripts with confidence
    scores.

    The service handles two cases transparently:
    1. Short recordings — transcribe the single processed WAV directly.
    2. Long recordings split by AudioPreprocessor — transcribe each segment
       and stitch them together, adjusting timestamps by each segment's
       start offset.
    """

    def transcribe(
        self,
        audio_path: Path,
        segments: Optional[List[AudioSegment]] = None,
        language: Optional[str] = None,
    ) -> TranscriptionResult:
        """
        Transcribe *audio_path* (or the provided segments) and return a
        structured TranscriptionResult.

        Parameters
        ----------
        audio_path : Path
            Full processed WAV (used when segments is None or empty).
        segments : list[AudioSegment] | None
            Pre-split audio chunks; each is transcribed individually and
            results are merged.
        language : str | None
            BCP-47 language hint (e.g. "en").  When None, Whisper detects
            the language automatically.

        Returns
        -------
        TranscriptionResult
        """
        with timed_stage("transcription"):
            if segments:
                return self._transcribe_segments(segments, language)
            return self._transcribe_single(audio_path, language)

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _transcribe_single(
        self, audio_path: Path, language: Optional[str]
    ) -> TranscriptionResult:
        """Transcribe one file and build the result."""
        global _model_cache
        model = _get_model()

        logger.info("Transcribing '%s' with model='%s'", audio_path.name, settings.WHISPER_MODEL)

        try:
            raw_segments, info = model.transcribe(  # type: ignore[attr-defined]
                str(audio_path),
                language=language,
                beam_size=settings.WHISPER_BEAM_SIZE,
                word_timestamps=True,
                vad_filter=True,           # skip long silences
                vad_parameters={
                    "min_silence_duration_ms": 500,
                    "speech_pad_ms": 200,
                },
                condition_on_previous_text=True,  # improves context continuity
            )
        except Exception as exc:
            if "cuda" in str(exc).lower() or "cublas" in str(exc).lower() or "out of memory" in str(exc).lower():
                logger.warning("CUDA execution failed (%s). Clearing VRAM and retrying on CUDA...", exc)
                
                import gc
                gc.collect()
                import torch
                if torch.cuda.is_available():
                    torch.cuda.empty_cache()
                
                # Retry exact same call on the same CUDA model
                raw_segments, info = model.transcribe(  # type: ignore[attr-defined]
                    str(audio_path),
                    language=language,
                    beam_size=settings.WHISPER_BEAM_SIZE,
                    word_timestamps=True,
                    vad_filter=True,
                    vad_parameters={
                        "min_silence_duration_ms": 500,
                        "speech_pad_ms": 200,
                    },
                    condition_on_previous_text=True,
                )
            else:
                raise

        transcript_segments: List[TranscriptSegment] = []
        raw_text_parts: List[str] = []
        total_words = 0

        for seg in raw_segments:
            confidence = self._avg_confidence(seg)
            words = []
            if seg.words:
                words = [
                    {
                        "word": w.word,
                        "start": round(w.start, 3),
                        "end": round(w.end, 3),
                        "probability": round(w.probability, 4),
                    }
                    for w in seg.words
                ]
                total_words += len(words)

            transcript_segments.append(
                TranscriptSegment(
                    start=round(seg.start, 3),
                    end=round(seg.end, 3),
                    text=seg.text.strip(),
                    confidence=confidence,
                    words=words,
                )
            )
            raw_text_parts.append(seg.text.strip())

        detected_language = info.language or (language or "unknown")
        duration = info.duration or 0.0

        # Compute average confidence across all segments
        avg_conf = (
            sum(s.confidence for s in transcript_segments) / len(transcript_segments)
            if transcript_segments else 0.0
        )

        logger.info(
            "──── TRANSCRIPTION DIAGNOSTICS ────\n"
            "  model:             %s\n"
            "  detected_language: %s\n"
            "  duration:          %.1fs\n"
            "  segments:          %d\n"
            "  total_words:       %d\n"
            "  avg_confidence:    %.3f\n"
            "───────────────────────────────────",
            settings.WHISPER_MODEL, detected_language, duration,
            len(transcript_segments), total_words, avg_conf,
        )

        if avg_conf < 0.4:
            logger.warning(
                "⚠ Low average confidence (%.3f) — possible language mismatch or "
                "poor audio quality. Consider setting language hint explicitly.",
                avg_conf,
            )

        return TranscriptionResult(
            segments=transcript_segments,
            language=detected_language,
            duration_seconds=duration,
            raw_text=" ".join(raw_text_parts),
        )

    def _transcribe_segments(
        self,
        segments: List[AudioSegment],
        language: Optional[str],
    ) -> TranscriptionResult:
        """
        Transcribe each chunk independently and merge, offsetting timestamps
        by each segment's start_seconds.

        De-duplicates text near segment boundaries using a simple overlap
        check on the last / first sentence of adjacent chunks.
        """
        all_segments: List[TranscriptSegment] = []
        detected_language = language or "unknown"
        total_duration = 0.0
        raw_parts: List[str] = []

        for chunk in segments:
            logger.info(
                "Transcribing segment %d/%d (%.0fs – %.0fs)",
                chunk.index + 1, len(segments),
                chunk.start_seconds, chunk.end_seconds,
            )
            chunk_result = self._transcribe_single(Path(chunk.path), language)

            if chunk_result.language != "unknown":
                detected_language = chunk_result.language

            offset = chunk.start_seconds
            for seg in chunk_result.segments:
                adjusted = TranscriptSegment(
                    start=round(seg.start + offset, 3),
                    end=round(seg.end + offset, 3),
                    text=seg.text,
                    confidence=seg.confidence,
                    words=[
                        {**w, "start": round(w["start"] + offset, 3), "end": round(w["end"] + offset, 3)}
                        for w in seg.words
                    ],
                )
                # Skip segments that completely overlap with already-seen range
                if all_segments and adjusted.start < all_segments[-1].end - 0.1:
                    continue
                all_segments.append(adjusted)

            raw_parts.append(chunk_result.raw_text)
            total_duration = max(total_duration, chunk.end_seconds)

        raw_text = " ".join(raw_parts)

        logger.info(
            "Merged %d segments from %d chunks — language='%s'",
            len(all_segments), len(segments), detected_language,
        )

        return TranscriptionResult(
            segments=all_segments,
            language=detected_language,
            duration_seconds=total_duration,
            raw_text=raw_text,
        )

    def unload_model(self) -> None:
        """Free the Whisper model from memory."""
        unload_model()

    # ------------------------------------------------------------------
    # Utility
    # ------------------------------------------------------------------

    @staticmethod
    def _avg_confidence(segment: object) -> float:
        """
        Convert Whisper's avg_logprob (negative float) to a 0–1 confidence
        score.  avg_logprob = 0 means perfect confidence; −∞ means no signal.

        We clamp to [−2, 0] and map linearly to [0, 1].
        """
        try:
            logprob = float(segment.avg_logprob)  # type: ignore[attr-defined]
        except (AttributeError, TypeError):
            return 0.0
        clamped = max(-2.0, min(0.0, logprob))
        return round(1.0 - abs(clamped) / 2.0, 4)
