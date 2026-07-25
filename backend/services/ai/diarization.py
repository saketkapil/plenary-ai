"""
backend/services/ai/diarization.py

Speaker diarization module using pyannote.audio 4.x.

Key changes vs original:
- use_auth_token= removed; pyannote 4.x uses token= (huggingface_hub standard)
- Audio is pre-loaded via soundfile into a waveform dict and passed directly
  to the pipeline, bypassing the torchcodec dependency entirely
- GatedRepoError is caught explicitly and surfaced with clear setup instructions
- Fallback (single-speaker) is preserved but only triggered for genuine runtime
  failures, not for the API-mismatch crash that was silently hiding the real error

Public API:
    service = SpeakerDiarizationService()
    diarization: DiarizationResult = service.diarize(audio_path)
    speaker_segments = service.merge_with_transcript(diarization, transcription)
"""

from __future__ import annotations

import logging
import warnings
from pathlib import Path
from typing import Dict, List, Optional

from backend.config import settings
from backend.services.ai.models import (
    DiarizationResult,
    SpeakerSegment,
    SpeakerTranscriptSegment,
    TranscriptionResult,
)
from backend.services.ai.utils import resolve_device, timed_stage

logger = logging.getLogger(__name__)

# Module-level pipeline cache — loaded once per process
_pipeline_cache: Optional[object] = None


def _load_audio_as_waveform_dict(audio_path: Path) -> dict:
    """
    Load a WAV file into a dict understood by pyannote 4.x Audio class.

    pyannote 4.x dropped file-path support in favour of torchcodec.  Since
    torchcodec requires FFmpeg DLLs that are not reliably present on Windows,
    we pre-load the audio ourselves via soundfile (pure C, no DLLs needed) and
    pass the result as a {'waveform': (C, T) tensor, 'sample_rate': int} dict,
    which pyannote explicitly documents as the offline/in-memory input format.
    """
    import soundfile as sf  # type: ignore
    import torch  # type: ignore

    # soundfile returns (samples, channels) float32 — transpose to (channels, samples)
    audio_data, sample_rate = sf.read(str(audio_path), dtype="float32", always_2d=True)
    waveform = torch.from_numpy(audio_data.T)  # shape: (channels, time)
    return {"waveform": waveform, "sample_rate": sample_rate}


def _get_pipeline() -> object:
    """
    Load and cache the pyannote diarization pipeline.

    Authentication
    --------------
    pyannote.audio 3.x used ``use_auth_token=``; pyannote.audio 4.x aligns
    with huggingface_hub and uses ``token=`` instead.

    Model gate
    ----------
    The pyannote/speaker-diarization-3.1 model and its sub-models
    (pyannote/segmentation-3.0, pyannote/wespeaker-voxceleb-resnet34-LM)
    are gated on Hugging Face.  You must:
      1. Create a HF account and generate a token at
         https://huggingface.co/settings/tokens
      2. Accept the terms at BOTH:
         - https://huggingface.co/pyannote/speaker-diarization-3.1
         - https://huggingface.co/pyannote/segmentation-3.0
      3. Set HF_TOKEN in .env

    Raises
    ------
    RuntimeError
        If the token is missing, the model gate has not been accepted, or the
        pyannote package is not installed.
    """
    global _pipeline_cache
    if _pipeline_cache is not None:
        return _pipeline_cache

    if not settings.HF_TOKEN:
        raise RuntimeError(
            "HF_TOKEN is not set. Speaker diarization requires a Hugging Face token.\n"
            "Steps:\n"
            "  1. Create a token at https://huggingface.co/settings/tokens\n"
            "  2. Accept terms at https://huggingface.co/pyannote/speaker-diarization-3.1\n"
            "  3. Accept terms at https://huggingface.co/pyannote/segmentation-3.0\n"
            "  4. Add HF_TOKEN=hf_... to your .env file"
        )

    try:
        from pyannote.audio import Pipeline  # type: ignore
        import torch  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "pyannote.audio is not installed. Run: pip install pyannote.audio"
        ) from exc

    device_str = resolve_device()
    device = torch.device(device_str)

    logger.info(
        "Loading pyannote pipeline '%s' on %s ...",
        settings.DIARIZATION_MODEL,
        device_str,
    )

    # Suppress the torchcodec UserWarning during model load — we handle audio
    # loading ourselves via soundfile so this warning is irrelevant.
    with warnings.catch_warnings():
        warnings.filterwarnings(
            "ignore",
            message="torchcodec is not installed correctly",
            category=UserWarning,
        )
        try:
            # pyannote 4.x: token= (NOT use_auth_token=)
            pipeline = Pipeline.from_pretrained(
                settings.DIARIZATION_MODEL,
                token=settings.HF_TOKEN,
                cache_dir=settings.AI_MODEL_CACHE_DIR or None,
            )
        except Exception as exc:
            exc_type = type(exc).__name__
            exc_str = str(exc)

            # Catch gated-model 403 / 401 errors and give actionable guidance
            if "GatedRepo" in exc_type or "403" in exc_str or "401" in exc_str:
                raise RuntimeError(
                    "Hugging Face returned a gated-model error (403/401).\n"
                    "Your token is set but you have NOT accepted the model's terms of use.\n"
                    "Fix:\n"
                    "  1. Visit https://huggingface.co/pyannote/speaker-diarization-3.1\n"
                    "     and click 'Agree and access repository'\n"
                    "  2. Visit https://huggingface.co/pyannote/segmentation-3.0\n"
                    "     and click 'Agree and access repository'\n"
                    "  3. Re-run the pipeline — the model will download automatically\n"
                    f"Original error: {exc_str[:300]}"
                ) from exc

            raise RuntimeError(
                f"Failed to load pyannote pipeline: {exc_type}: {exc_str[:400]}"
            ) from exc

    pipeline.to(device)
    _pipeline_cache = pipeline
    logger.info("Pyannote pipeline loaded successfully on %s", device_str)
    return _pipeline_cache


class SpeakerDiarizationService:
    """
    Wraps pyannote.audio 4.x to produce speaker-labelled time segments and
    merge them with the Whisper transcript.

    Audio input strategy
    --------------------
    Instead of passing a file path (which requires torchcodec on pyannote 4.x),
    we load the WAV into memory using soundfile and hand pyannote a
    ``{'waveform': tensor, 'sample_rate': int}`` dict.  This is the officially
    documented offline/in-memory input format and requires no extra system libs.

    Fallback behaviour
    ------------------
    If the HF token is missing or the model gate is not accepted, ``diarize()``
    raises rather than silently degrading to single-speaker output — the caller
    (pipeline.py) already has a try/except that handles this gracefully and logs
    a clear warning.  Genuine runtime errors (OOM, corrupt audio, …) still fall
    back to a single-speaker result.
    """

    def diarize(
        self,
        audio_path: Path,
        num_speakers: Optional[int] = None,
    ) -> DiarizationResult:
        """
        Run speaker diarization on *audio_path*.

        Parameters
        ----------
        audio_path : Path
            Mono 16 kHz WAV produced by AudioPreprocessor.
        num_speakers : int | None
            Exact speaker count hint.  None → pyannote auto-detects,
            bounded by settings.DIARIZATION_MAX_SPEAKERS.

        Returns
        -------
        DiarizationResult
        """
        with timed_stage("diarization"):
            return self._run_diarization(audio_path, num_speakers)

    def merge_with_transcript(
        self,
        diarization: DiarizationResult,
        transcription: TranscriptionResult,
    ) -> List[SpeakerTranscriptSegment]:
        """
        Assign a speaker label to every Whisper segment using maximum-overlap
        matching against diarization turns.

        When no diarization segment overlaps a transcript segment (gap in
        speech or diarization was skipped), the label defaults to 'Speaker 1'.
        """
        with timed_stage("merge_transcript_diarization"):
            results: List[SpeakerTranscriptSegment] = []

            for t_seg in transcription.segments:
                speaker = self._best_speaker(
                    t_seg.start, t_seg.end, diarization.segments
                )
                results.append(
                    SpeakerTranscriptSegment(
                        speaker=speaker,
                        start=t_seg.start,
                        end=t_seg.end,
                        text=t_seg.text,
                        confidence=t_seg.confidence,
                    )
                )

            logger.info(
                "Merged %d transcript segments with %d diarization segments → %d speaker turns",
                len(transcription.segments),
                len(diarization.segments),
                len(results),
            )
            return results

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _run_diarization(
        self,
        audio_path: Path,
        num_speakers: Optional[int],
    ) -> DiarizationResult:
        """Load the pipeline and run inference using a waveform dict input."""
        pipeline = _get_pipeline()

        # Build kwargs for the pipeline call
        inference_kwargs: Dict[str, object] = {}
        if num_speakers is not None:
            inference_kwargs["num_speakers"] = num_speakers
        else:
            inference_kwargs["max_speakers"] = settings.DIARIZATION_MAX_SPEAKERS

        logger.info("Running diarization on '%s'", audio_path.name)

        # Pre-load audio as a waveform dict — avoids torchcodec entirely
        audio_input = _load_audio_as_waveform_dict(audio_path)

        # Suppress the torchcodec warning during inference too
        with warnings.catch_warnings():
            warnings.filterwarnings(
                "ignore",
                message="torchcodec is not installed correctly",
                category=UserWarning,
            )
            annotation = pipeline(audio_input, **inference_kwargs)  # type: ignore[call-arg]

        # Map pyannote's internal SPEAKER_XX labels to friendly "Speaker N" names
        speaker_map: Dict[str, str] = {}
        speaker_counter = 1
        segments: List[SpeakerSegment] = []

        for turn, _, raw_label in annotation.itertracks(yield_label=True):
            if raw_label not in speaker_map:
                speaker_map[raw_label] = f"Speaker {speaker_counter}"
                speaker_counter += 1

            label = speaker_map[raw_label]
            segments.append(
                SpeakerSegment(
                    speaker=label,
                    start=round(turn.start, 3),
                    end=round(turn.end, 3),
                )
            )

        num_speakers_detected = len(speaker_map)
        logger.info(
            "Diarization complete — %d speaker(s) detected, %d turns",
            num_speakers_detected,
            len(segments),
        )

        return DiarizationResult(
            segments=segments,
            num_speakers=num_speakers_detected,
        )

    @staticmethod
    def _best_speaker(
        t_start: float,
        t_end: float,
        diarization_segments: List[SpeakerSegment],
    ) -> str:
        """
        Return the speaker whose diarization segment overlaps [t_start, t_end]
        the most.  Falls back to 'Speaker 1' when no overlap exists.
        """
        if not diarization_segments:
            return "Speaker 1"

        best_speaker = "Speaker 1"
        best_overlap = 0.0

        for d_seg in diarization_segments:
            overlap_start = max(t_start, d_seg.start)
            overlap_end = min(t_end, d_seg.end)
            overlap = max(0.0, overlap_end - overlap_start)

            if overlap > best_overlap:
                best_overlap = overlap
                best_speaker = d_seg.speaker

        return best_speaker
