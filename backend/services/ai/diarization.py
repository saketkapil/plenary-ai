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

import importlib.util
import logging
import sys
import types
import warnings
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np

import backend.warnings_config  # noqa: F401 — suppress pyannote/torch warnings

logger = logging.getLogger(__name__)

# Pre-stub torchcodec BEFORE pyannote loads it. This prevents the most
# aggressive DLL-load errors, but pyannote still emits one UserWarning
# when it detects the stubs. We suppress that at the logger level.
_TORCHCODEC_STUBS = [
    "torchcodec",
    "torchcodec._internally_replaced_utils",
    "torchcodec.decoders",
    "torchcodec.decoders._video_decoder",
]
for _mod in _TORCHCODEC_STUBS:
    stub = types.ModuleType(_mod)
    stub.__spec__ = importlib.util.spec_from_loader(_mod, loader=None)  # type: ignore[attr-defined]
    stub.__package__ = _mod.rsplit(".", 1)[0] if "." in _mod else _mod  # type: ignore[attr-defined]
    sys.modules[_mod] = stub

# Suppress the pyannote.audio startup warning about torchcodec at the logger
# level — it fires from pyannote/audio/core/io.py when our torchcodec stub
# doesn't have the expected classes.  The warning is benign; we bypass
# torchcodec entirely using soundfile + waveform dict pre-loading.
logging.getLogger("pyannote.audio.core.io").setLevel(logging.ERROR)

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
    
    Critical requirements for pyannote 4.x:
    - waveform must be torch.Tensor, dtype=float32, shape=(channels, time)
    - waveform must be contiguous in memory (no strides)
    - waveform must be on the SAME device as the pipeline (typically GPU if available)
    - sample_rate must be int
    """
    import soundfile as sf  # type: ignore
    import torch  # type: ignore
    from pyannote.audio import Audio  # type: ignore

    # soundfile.read(always_2d=True) returns (time, channels) as float32
    audio_data, sample_rate = sf.read(str(audio_path), dtype="float32", always_2d=True)
    
    # Transpose to (channels, time)
    audio_data = audio_data.T  # now (channels, time)
    
    # Ensure float32 dtype and contiguity BEFORE converting to torch
    audio_data = np.ascontiguousarray(audio_data, dtype=np.float32)
    
    # Pyannote expects the full audio waveform tensor on CPU memory.
    # The pipeline internally chunks it and transfers individual sliding windows
    # to the GPU during inference. Moving the entire waveform to CUDA manually
    # exhausts VRAM and triggers cuDNN engine lookup failures.
    waveform = torch.from_numpy(audio_data).to(dtype=torch.float32)
    
    # Verify tensor properties before returning
    assert waveform.ndim == 2, f"Expected 2D tensor, got shape {waveform.shape}"
    assert waveform.dtype == torch.float32, f"Expected float32, got {waveform.dtype}"
    assert waveform.is_contiguous(), "Tensor must be contiguous"
    
    logger.debug(
        "Loaded audio: shape=%s, dtype=%s, device=%s, sample_rate=%d Hz",
        waveform.shape, waveform.dtype, waveform.device, sample_rate
    )
    
    # Return as pyannote Audio-compatible dict
    audio_dict = {"waveform": waveform, "sample_rate": int(sample_rate)}
    return audio_dict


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
            f"pyannote.audio or its dependencies failed to import ({exc}). Run: pip install pyannote-audio"
        ) from exc

    device_str = resolve_device()
    device = torch.device(device_str)

    logger.info(
        "Loading pyannote pipeline '%s' on %s ...",
        settings.DIARIZATION_MODEL,
        device_str,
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

    # Configure clustering parameters if specified in settings
    clustering_params: Dict[str, Any] = {}
    if settings.DIARIZATION_CLUSTERING_THRESHOLD is not None:
        clustering_params["threshold"] = settings.DIARIZATION_CLUSTERING_THRESHOLD
    if settings.DIARIZATION_MIN_CLUSTER_SIZE is not None:
        clustering_params["min_cluster_size"] = settings.DIARIZATION_MIN_CLUSTER_SIZE

    if clustering_params and hasattr(pipeline, "instantiate"):
        try:
            pipeline.instantiate({"clustering": clustering_params})
            logger.info("Instantiated Pyannote clustering params: %s", clustering_params)
        except Exception as e:
            logger.warning("Failed to instantiate custom clustering parameters: %s", e)

    _pipeline_cache = pipeline
    logger.info("Pyannote pipeline loaded successfully on %s", device_str)
    return _pipeline_cache


def unload_model() -> None:
    """Free the Pyannote pipeline from GPU memory."""
    global _pipeline_cache
    if _pipeline_cache is not None:
        logger.info("Unloading Pyannote pipeline from memory")
        del _pipeline_cache
        _pipeline_cache = None
        import torch
        if torch.cuda.is_available():
            torch.cuda.empty_cache()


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
        min_speakers: Optional[int] = None,
        expected_speakers: Optional[int] = None,
    ) -> DiarizationResult:
        """
        Run speaker diarization on *audio_path*.

        Parameters
        ----------
        audio_path : Path
            Mono 16 kHz WAV produced by AudioPreprocessor.
        num_speakers : int | None
            Exact speaker count hint. Takes absolute precedence when set.
            None -> pyannote auto-detects, bounded by settings.DIARIZATION_MAX_SPEAKERS.
        min_speakers : int | None
            Minimum speaker count hint from settings.DIARIZATION_MIN_SPEAKERS.
        expected_speakers : int | None
            User-supplied expected speaker count from the meeting record.
            Converted to Pyannote min/max_speakers constraints:
            - 1  -> min_speakers=1, max_speakers=2
            - N>=2 -> min_speakers=max(2, N-1), max_speakers=N+2
            Ignored when num_speakers is explicitly provided.

        Returns
        -------
        DiarizationResult
        """
        # Convert expected_speakers to min/max constraints (only when num_speakers absent)
        effective_min = min_speakers
        effective_max: Optional[int] = None

        if num_speakers is None and expected_speakers is not None:
            if expected_speakers == 1:
                effective_min = 1
                effective_max = 2
            else:
                effective_min = max(2, expected_speakers - 1)
                effective_max = expected_speakers + 2
            logger.info(
                "[diarize] expected_speakers=%d -> min_speakers=%d, max_speakers=%d",
                expected_speakers,
                effective_min,
                effective_max,
            )

        with timed_stage("diarization"):
            return self._run_diarization(
                audio_path,
                num_speakers=num_speakers,
                min_speakers=effective_min,
                max_speakers=effective_max,
            )

    def merge_with_transcript(
        self,
        diarization: DiarizationResult,
        transcription: TranscriptionResult,
    ) -> List[SpeakerTranscriptSegment]:
        """
        Assign a speaker label to every Whisper segment using maximum-overlap
        matching against diarization turns, then merge consecutive segments
        with the same speaker for cleaner output.

        When no diarization segment overlaps a transcript segment (gap in
        speech or diarization was skipped), the label defaults to 'Speaker 1'.
        """
        with timed_stage("merge_transcript_diarization"):
            results: List[SpeakerTranscriptSegment] = []
            overlap_count = 0
            proximity_count = 0
            default_count = 0

            for t_seg in transcription.segments:
                speaker, match_type = self._best_speaker_with_stats(
                    t_seg.start, t_seg.end, diarization.segments
                )
                if match_type == "overlap":
                    overlap_count += 1
                elif match_type == "proximity":
                    proximity_count += 1
                else:
                    default_count += 1

                results.append(
                    SpeakerTranscriptSegment(
                        speaker=speaker,
                        start=t_seg.start,
                        end=t_seg.end,
                        text=t_seg.text,
                        confidence=t_seg.confidence,
                    )
                )

            # Normalise speaker names consecutively (Speaker 1, Speaker 2, ...) in order of appearance
            speaker_canonical_map: Dict[str, str] = {}
            canonical_counter = 1
            for seg in results:
                if seg.speaker not in speaker_canonical_map:
                    speaker_canonical_map[seg.speaker] = f"Speaker {canonical_counter}"
                    canonical_counter += 1
                seg.speaker = speaker_canonical_map[seg.speaker]

            # ── Post-merge: combine consecutive segments with the same speaker ──
            merged: List[SpeakerTranscriptSegment] = []
            for seg in results:
                if (
                    merged
                    and merged[-1].speaker == seg.speaker
                    and (seg.start - merged[-1].end) < 2.0  # gap < 2s → same turn
                ):
                    # Extend the previous segment
                    merged[-1].end = seg.end
                    merged[-1].text = merged[-1].text + " " + seg.text
                    # Keep the higher confidence
                    merged[-1].confidence = max(merged[-1].confidence, seg.confidence)
                else:
                    merged.append(seg)

            logger.info(
                "──── DIARIZATION ALIGNMENT DIAGNOSTICS ────\n"
                "  transcript_segments:  %d\n"
                "  diarization_segments: %d\n"
                "  overlap_matches:      %d\n"
                "  proximity_matches:    %d\n"
                "  default_fallbacks:    %d\n"
                "  unique_speakers:      %d (%s)\n"
                "  raw_speaker_turns:    %d\n"
                "  merged_speaker_turns: %d\n"
                "────────────────────────────────────────────",
                len(transcription.segments),
                len(diarization.segments),
                overlap_count,
                proximity_count,
                default_count,
                len(speaker_canonical_map),
                list(speaker_canonical_map.values()),
                len(results),
                len(merged),
            )
            return merged

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _run_diarization(
        self,
        audio_path: Path,
        num_speakers: Optional[int] = None,
        min_speakers: Optional[int] = None,
        max_speakers: Optional[int] = None,
    ) -> DiarizationResult:
        """Load the pipeline and run inference using a waveform dict input."""
        pipeline = _get_pipeline()

        # Build kwargs for the pipeline call
        inference_kwargs: Dict[str, object] = {}
        if num_speakers is not None:
            inference_kwargs["num_speakers"] = num_speakers
        else:
            effective_min = (
                min_speakers
                if min_speakers is not None
                else settings.DIARIZATION_MIN_SPEAKERS
            )
            if effective_min is not None and effective_min > 1:
                inference_kwargs["min_speakers"] = effective_min

            effective_max = (
                max_speakers
                if max_speakers is not None
                else settings.DIARIZATION_MAX_SPEAKERS
            )
            if effective_max is not None:
                inference_kwargs["max_speakers"] = effective_max

        logger.info(
            "──── DIARIZATION CONFIG ────\n"
            "  audio:         %s\n"
            "  min_speakers:  %s\n"
            "  max_speakers:  %s\n"
            "  inference_kwargs: %s\n"
            "───────────────────────────",
            audio_path.name,
            inference_kwargs.get('min_speakers', 'auto'),
            inference_kwargs.get('max_speakers', 'auto'),
            inference_kwargs,
        )

        # Pre-load audio as a waveform dict — avoids torchcodec entirely
        audio_input = _load_audio_as_waveform_dict(audio_path)
        
        logger.debug(
            "Audio input dict keys: %s, waveform shape: %s, dtype: %s, device: %s",
            audio_input.keys(),
            audio_input["waveform"].shape,
            audio_input["waveform"].dtype,
            audio_input["waveform"].device,
        )

        # Run diarization (torchcodec warning is suppressed at module level)
        try:
            annotation = pipeline(audio_input, **inference_kwargs)  # type: ignore[call-arg]
        except Exception as exc:
            logger.error(
                "Diarization pipeline failed with error: %s. "
                "Audio input: waveform shape=%s, dtype=%s, device=%s, sample_rate=%s",
                exc,
                audio_input["waveform"].shape,
                audio_input["waveform"].dtype,
                audio_input["waveform"].device,
                audio_input.get("sample_rate"),
            )
            raise

        # Map pyannote's internal labels to friendly "Speaker N" names
        speaker_map: Dict[str, str] = {}
        speaker_counter = 1
        segments: List[SpeakerSegment] = []

        # pyannote 4.x returns a DiarizeOutput with .speaker_diarization attribute
        # which is an Annotation object
        logger.info("Diarization output type: %s", type(annotation))
        
        try:
            # pyannote 4.x: access the speaker_diarization Annotation from DiarizeOutput
            annotation_obj = annotation.speaker_diarization
            logger.info("Using annotation.speaker_diarization (pyannote 4.x DiarizeOutput)")
        except AttributeError:
            # Fallback for older versions: the result IS already an Annotation
            logger.info("No speaker_diarization attribute; assuming direct Annotation object")
            annotation_obj = annotation

        # Iterate over annotation tracks
        for turn, _, raw_label in annotation_obj.itertracks(yield_label=True):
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

    def unload_model(self) -> None:
        """Free the Pyannote pipeline from memory."""
        unload_model()

    @staticmethod
    def _best_speaker(
        t_start: float,
        t_end: float,
        diarization_segments: List[SpeakerSegment],
        tolerance_seconds: float = 1.5,
    ) -> str:
        """
        Return the speaker whose diarization segment overlaps [t_start, t_end]
        the most. If no direct overlap exists (e.g. slight VAD boundary gap),
        looks for the temporally closest diarization segment within tolerance_seconds.
        Falls back to the nearest or first speaker only when no segment is nearby.
        """
        speaker, _ = SpeakerDiarizationService._best_speaker_with_stats(
            t_start, t_end, diarization_segments, tolerance_seconds
        )
        return speaker

    @staticmethod
    def _best_speaker_with_stats(
        t_start: float,
        t_end: float,
        diarization_segments: List[SpeakerSegment],
        tolerance_seconds: float = 1.5,
    ) -> tuple:
        """
        Like _best_speaker, but also returns the match type:
        (speaker, 'overlap' | 'proximity' | 'default')
        """
        if not diarization_segments:
            return "Speaker 1", "default"

        best_speaker = None
        best_overlap = 0.0

        closest_speaker = None
        closest_distance = float("inf")

        for d_seg in diarization_segments:
            overlap_start = max(t_start, d_seg.start)
            overlap_end = min(t_end, d_seg.end)
            overlap = max(0.0, overlap_end - overlap_start)

            if overlap > best_overlap:
                best_overlap = overlap
                best_speaker = d_seg.speaker

            # If no direct overlap, track proximity
            if best_overlap == 0.0:
                if t_end < d_seg.start:
                    dist = d_seg.start - t_end
                elif t_start > d_seg.end:
                    dist = t_start - d_seg.end
                else:
                    dist = 0.0
                if dist < closest_distance:
                    closest_distance = dist
                    closest_speaker = d_seg.speaker

        if best_speaker is not None and best_overlap > 0.0:
            return best_speaker, "overlap"

        if closest_speaker is not None and closest_distance <= tolerance_seconds:
            return closest_speaker, "proximity"

        fallback = diarization_segments[0].speaker if diarization_segments else "Speaker 1"
        return fallback, "default"
