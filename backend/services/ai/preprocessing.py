"""
backend/services/ai/preprocessing.py

Audio preprocessing module for the Plenary AI Meeting Processing Pipeline.

Responsibilities:
- Accept any supported media file (mp3, wav, m4a, mp4, mov)
- Convert to mono 16 kHz WAV via FFmpeg
- Apply robust loudness normalization (NO aggressive silence removal)
- Apply optional gentle noise reduction with validation
- Segment long recordings into overlapping chunks for Whisper
- Validate at every stage with comprehensive diagnostics

Public API:
    preprocessor = AudioPreprocessor()
    result: PreprocessingResult = preprocessor.process(input_path, work_dir)
"""

from __future__ import annotations

import logging
import math
import subprocess
from pathlib import Path
from typing import List, Optional, Tuple

import numpy as np

from backend.config import settings
from backend.services.ai.models import AudioSegment, PreprocessingResult
from backend.services.ai.utils import get_ffmpeg_path, seconds_to_hhmmss, timed_stage

logger = logging.getLogger(__name__)

# Supported source extensions
SUPPORTED_EXTENSIONS = {".mp3", ".wav", ".m4a", ".mp4", ".mov", ".webm", ".ogg", ".pdf"}


class AudioPreprocessingError(Exception):
    """Raised when a preprocessing step fails unrecoverably."""


class AudioPreprocessor:
    """
    Converts any supported meeting media file to a clean mono 16 kHz WAV
    and optionally splits it into overlapping segments.

    Pipeline:
    1. Validate input file
    2. Extract audio via FFmpeg → raw.wav
    3. Validate extracted WAV
    4. Normalize loudness (NO silence removal) → normalised.wav
    5. Validate normalized WAV
    6. Apply optional noise reduction → denoised.wav
    7. Validate denoised WAV
    8. Segment if necessary
    9. Return PreprocessingResult

    Parameters
    ----------
    sample_rate : int
        Target sample rate (default from settings, typically 16000).
    max_segment_seconds : int
        Maximum length of each audio chunk. Files shorter than this value are
        not split.  Set to 0 to disable segmentation entirely.
    overlap_seconds : int
        Overlap between consecutive segments so Whisper never misses words
        at chunk boundaries.
    """

    def __init__(
        self,
        sample_rate: int = 0,
        max_segment_seconds: int = 0,
        overlap_seconds: int = 0,
    ) -> None:
        self.sample_rate = sample_rate or settings.AUDIO_SAMPLE_RATE
        self.max_segment_seconds = (
            max_segment_seconds or settings.MAX_SEGMENT_LENGTH_SECONDS
        )
        self.overlap_seconds = overlap_seconds or settings.SEGMENT_OVERLAP_SECONDS
        self._ffmpeg = get_ffmpeg_path()

    # ------------------------------------------------------------------
    # Public interface
    # ------------------------------------------------------------------

    def process(self, input_path: Path, work_dir: Path) -> PreprocessingResult:
        """
        Full preprocessing pipeline with validation at every stage.

        Steps
        -----
        1. Validate input file exists and is supported format
        2. Extract audio to mono WAV via FFmpeg
        3. Validate extracted audio has non-zero duration
        4. Apply EBU R128 loudness normalization (NO silence removal)
        5. Validate normalized audio still has non-zero duration
        6. Apply optional spectral noise reduction
        7. Validate denoised audio has non-zero duration and valid samples
        8. Probe final duration and raise error if zero
        9. Segment if longer than max_segment_seconds

        Parameters
        ----------
        input_path : Path
            Path to the source media file.
        work_dir : Path
            Directory for all intermediate and output files.

        Returns
        -------
        PreprocessingResult

        Raises
        ------
        AudioPreprocessingError
            If any validation fails (zero duration, NaN, Inf, empty frames)
        """
        with timed_stage("preprocessing"):
            self._validate_input(input_path)
            self._log_input_file(input_path)

            # PDF files are documents, not audio/video
            # Skip all audio preprocessing and return minimal valid result
            # OCR will handle text extraction from PDF pages separately
            if input_path.suffix.lower() == ".pdf":
                return PreprocessingResult(
                    original_path=str(input_path),
                    processed_path=str(input_path),  # Return original PDF path
                    segments=[],
                    duration_seconds=0.0,
                    sample_rate=0,
                    channels=0,
                )

            # Ensure work_dir exists before any FFmpeg call writes into it
            work_dir.mkdir(parents=True, exist_ok=True)

            # Step 1 – convert to raw mono WAV
            raw_wav = work_dir / "raw.wav"
            self._convert_to_wav(input_path, raw_wav)
            self._validate_wav(raw_wav, stage="after_extraction")

            # Step 2 – loudness normalisation (NO silence removal)
            normalised_wav = work_dir / "normalised.wav"
            self._normalise_and_trim(raw_wav, normalised_wav)
            self._validate_wav(normalised_wav, stage="after_normalization")

            # Step 3 – spectral noise reduction
            denoised_wav = work_dir / "denoised.wav"
            self._denoise(normalised_wav, denoised_wav)
            self._validate_wav(denoised_wav, stage="after_denoising")

            # Step 4 – probe final duration and validate
            duration = self._probe_duration(denoised_wav)
            if duration <= 0.0:
                raise AudioPreprocessingError(
                    f"Final audio has zero or negative duration ({duration}s). "
                    "This indicates a critical preprocessing failure. "
                    "Check FFmpeg logs above and ensure input file has audio."
                )

            # Step 5 – segment if necessary
            segments: List[AudioSegment] = []
            if duration > self.max_segment_seconds:
                segments = self._segment(denoised_wav, work_dir, duration)

            # Step 5a – conservative preprocessing specifically for diarization.
            # Creates a separate diarization_prepared.wav that:
            #   - removes sub-bass rumble (highpass @ 80Hz)
            #   - attenuates room resonance / boxiness (200Hz EQ)
            #   - applies conservative 10 dB adaptive FFT noise reduction
            #   - softly gates reverb tails during pauses (agate)
            #   - re-normalises to EBU R128 so far-field voices match near-mic levels
            # Whisper continues to use denoised.wav — this path is untouched.
            diarization_wav = work_dir / "diarization_prepared.wav"
            diarization_path_str = self._preprocess_for_diarization(
                normalised_wav, diarization_wav
            )

            logger.info(
                "✓ Preprocessing complete — duration=%.1fs, segments=%d, "
                "processed_path=%s, diarization_path=%s",
                duration,
                len(segments),
                denoised_wav,
                diarization_path_str or "fallback",
            )

            return PreprocessingResult(
                original_path=str(input_path),
                processed_path=str(denoised_wav),
                normalised_path=str(normalised_wav),
                diarization_path=diarization_path_str,
                segments=segments,
                duration_seconds=duration,
                sample_rate=self.sample_rate,
                channels=1,
            )

    # ------------------------------------------------------------------
    # Step 1 – validation & diagnostics
    # ------------------------------------------------------------------

    def _log_input_file(self, path: Path) -> None:
        """Log detailed information about the input file."""
        try:
            stat = path.stat()
            size_mb = stat.st_size / (1024 * 1024)
            logger.info(
                "======== PREPROCESS ========\n"
                "Input file:\n"
                "  path=%s\n"
                "  exists=%s\n"
                "  size=%.2f MB (%d bytes)",
                path.absolute(),
                path.exists(),
                size_mb,
                stat.st_size,
            )
        except Exception as e:
            logger.warning("Could not stat input file: %s", e)

    def _validate_input(self, path: Path) -> None:
        if not path.exists():
            raise AudioPreprocessingError(f"Input file not found: {path}")
        suffix = path.suffix.lower()
        if suffix not in SUPPORTED_EXTENSIONS:
            raise AudioPreprocessingError(
                f"Unsupported format '{suffix}'. "
                f"Supported: {', '.join(sorted(SUPPORTED_EXTENSIONS))}"
            )

    def _validate_wav(self, wav_path: Path, stage: str = "unknown") -> None:
        """
        Comprehensive validation of a WAV file at any stage.

        Checks:
        - File exists
        - File size > 0
        - Duration > 0
        - Frames > 0
        - Waveform has valid shape
        - No NaN or Inf values in samples
        - RMS energy is reasonable (not completely silent)

        Raises AudioPreprocessingError if any check fails.
        """
        if not wav_path.exists():
            raise AudioPreprocessingError(
                f"[{stage}] WAV file does not exist: {wav_path}"
            )

        stat = wav_path.stat()
        if stat.st_size == 0:
            raise AudioPreprocessingError(
                f"[{stage}] WAV file is empty (0 bytes): {wav_path}"
            )

        # Probe metadata
        try:
            import soundfile as sf  # type: ignore

            info = sf.info(str(wav_path))
            duration = float(info.duration)
            frames = int(info.frames)
            samplerate = int(info.samplerate)
            channels = int(info.channels)

            if duration <= 0.0:
                raise AudioPreprocessingError(
                    f"[{stage}] WAV has zero or negative duration ({duration}s). "
                    f"File may be corrupted or empty."
                )

            if frames <= 0:
                raise AudioPreprocessingError(
                    f"[{stage}] WAV has zero frames. Duration={duration}s, "
                    f"file size={stat.st_size} bytes."
                )

            # Load the actual waveform to check for NaN/Inf
            waveform, sr = sf.read(str(wav_path), dtype="float32")
            waveform_shape = waveform.shape

            if waveform.size == 0:
                raise AudioPreprocessingError(
                    f"[{stage}] Waveform is empty after loading. "
                    f"Shape={waveform_shape}, reported frames={frames}."
                )

            # Check for NaN/Inf
            if np.isnan(waveform).any():
                raise AudioPreprocessingError(
                    f"[{stage}] Waveform contains NaN values. "
                    f"Shape={waveform_shape}, {np.isnan(waveform).sum()} NaNs detected."
                )

            if np.isinf(waveform).any():
                raise AudioPreprocessingError(
                    f"[{stage}] Waveform contains Inf values. "
                    f"Shape={waveform_shape}, {np.isinf(waveform).sum()} Infs detected."
                )

            # Compute statistics
            rms = np.sqrt(np.mean(waveform**2)) if waveform.size > 0 else 0.0
            min_val = float(np.min(waveform)) if waveform.size > 0 else 0.0
            max_val = float(np.max(waveform)) if waveform.size > 0 else 0.0

            # Check for completely silent audio (RMS < 1e-6 threshold)
            # This catches silent video files and extraction failures
            if rms < 1e-6 and stage in ("after_extraction", "after_normalization"):
                raise AudioPreprocessingError(
                    f"[{stage}] Audio is completely silent (RMS={rms:.2e}). "
                    f"The uploaded video likely has no audio track or the audio is muted. "
                    f"Please upload a video with audible speech content."
                )

            logger.info(
                "[%s] ✓ WAV valid:\n"
                "  duration=%.3fs\n"
                "  frames=%d\n"
                "  samplerate=%d Hz\n"
                "  channels=%d\n"
                "  shape=%s\n"
                "  size=%.2f MB\n"
                "  RMS=%.6f\n"
                "  min=%.6f, max=%.6f",
                stage,
                duration,
                frames,
                samplerate,
                channels,
                waveform_shape,
                stat.st_size / (1024 * 1024),
                rms,
                min_val,
                max_val,
            )

        except AudioPreprocessingError:
            raise
        except ImportError:
            logger.warning(
                "[%s] soundfile not available — skipping detailed waveform validation "
                "(checking file size only)",
                stage,
            )
        except Exception as e:
            raise AudioPreprocessingError(
                f"[{stage}] Failed to validate WAV: {e}"
            ) from e

    # ------------------------------------------------------------------
    # Step 2 – FFmpeg conversion
    # ------------------------------------------------------------------

    def _convert_to_wav(self, src: Path, dst: Path) -> None:
        """
        Use FFmpeg to extract audio, convert to mono PCM 16-bit WAV at the
        target sample rate.  Works for all container formats (mp4, m4a, mov …).
        """
        cmd = [
            self._ffmpeg,
            "-y",  # overwrite output
            "-i",
            str(src),  # input file
            "-vn",  # no video stream
            "-acodec",
            "pcm_s16le",  # PCM 16-bit little-endian
            "-ar",
            str(self.sample_rate),  # sample rate
            "-ac",
            "1",  # mono
            str(dst),
        ]
        self._run_ffmpeg(cmd, stage="convert_to_wav")
        logger.debug("Converted '%s' → '%s'", src.name, dst.name)

    # ------------------------------------------------------------------
    # Step 3 – normalisation + silence trimming
    # ------------------------------------------------------------------

    def _normalise_and_trim(self, src: Path, dst: Path) -> None:
        """
        Apply EBU R128 loudness normalisation via FFmpeg.

        Silence removal is intentionally NOT applied here. The silenceremove
        FFmpeg filter with stop_periods=-1 (remove all internal silence) was
        the root cause of duration=0.0s: it stripped entire recordings where
        the mic audio was quiet (e.g. screen recordings). Even stop_periods=1
        combined with loudnorm running after silence detection produced
        near-empty output because the signal is analysed pre-normalisation.

        Whisper handles silence internally and does not require pre-trimming.
        """
        cmd = [
            self._ffmpeg,
            "-y",
            "-i",
            str(src),
            "-af",
            "loudnorm=I=-23:TP=-1.5:LRA=11:linear=true",
            "-acodec",
            "pcm_s16le",
            "-ar",
            str(self.sample_rate),
            "-ac",
            "1",
            str(dst),
        ]
        self._run_ffmpeg(cmd, stage="normalise")
        logger.debug("Normalised '%s' → '%s'", src.name, dst.name)

    # ------------------------------------------------------------------
    # Step 4 – spectral noise reduction with robust error handling
    # ------------------------------------------------------------------

    def _denoise(self, src: Path, dst: Path) -> None:
        """
        Apply noisereduce spectral subtraction with robust validation.

        Strategy:
        1. Load normalized audio
        2. Extract noise profile from first 0.5s
        3. Apply noise reduction
        4. Validate output:
           - Check for NaN/Inf
           - Check output is not empty
           - Check output duration matches input
        5. If validation fails, skip denoising and use normalized audio as-is
        6. Never produce an empty WAV file

        Logs: input frames, output frames, any skipped stages, final result.
        """
        import shutil

        try:
            import soundfile as sf  # type: ignore
            import noisereduce as nr  # type: ignore

            # Load normalized audio
            audio, sr = sf.read(str(src), dtype="float32")
            input_frames = len(audio)
            input_duration = input_frames / sr

            logger.info(
                "[denoise] Input: frames=%d, duration=%.3fs, sr=%d Hz",
                input_frames,
                input_duration,
                sr,
            )

            # Extract noise profile from first 0.5s
            noise_clip_len = min(int(sr * 0.5), len(audio))
            if noise_clip_len <= 0:
                logger.warning(
                    "[denoise] Audio too short to extract noise profile (%.3fs). "
                    "Skipping noise reduction.",
                    input_duration,
                )
                shutil.copy2(src, dst)
                return

            noise_clip = audio[:noise_clip_len]

            # Apply noise reduction
            reduced = nr.reduce_noise(
                y=audio,
                sr=sr,
                y_noise=noise_clip,
                prop_decrease=0.75,
                stationary=False,
            )

            output_frames = len(reduced) if reduced is not None else 0

            logger.info(
                "[denoise] After reduction: frames=%d, output_frames=%d",
                input_frames,
                output_frames,
            )

            # Validate output
            if reduced is None or output_frames == 0:
                logger.warning(
                    "[denoise] Noise reduction produced empty or None output. "
                    "Using normalized audio instead."
                )
                shutil.copy2(src, dst)
                return

            # Check for NaN
            if np.isnan(reduced).any():
                nan_count = np.isnan(reduced).sum()
                logger.warning(
                    "[denoise] Output contains %d NaN values. "
                    "Using normalized audio instead.",
                    nan_count,
                )
                shutil.copy2(src, dst)
                return

            # Check for Inf
            if np.isinf(reduced).any():
                inf_count = np.isinf(reduced).sum()
                logger.warning(
                    "[denoise] Output contains %d Inf values. "
                    "Using normalized audio instead.",
                    inf_count,
                )
                shutil.copy2(src, dst)
                return

            # Check duration hasn't changed drastically
            output_duration = output_frames / sr
            duration_change_pct = (
                abs(output_duration - input_duration) / input_duration * 100
            )
            if duration_change_pct > 5.0:  # Allow up to 5% change
                logger.warning(
                    "[denoise] Duration changed by %.1f%% (input=%.3fs, output=%.3fs). "
                    "Possible corruption. Using normalized audio instead.",
                    duration_change_pct,
                    input_duration,
                    output_duration,
                )
                shutil.copy2(src, dst)
                return

            # All checks passed — write denoised audio
            sf.write(str(dst), reduced, sr, subtype="PCM_16")
            logger.info(
                "[denoise] ✓ Denoised audio written: %d frames at %d Hz",
                output_frames,
                sr,
            )

        except ImportError as e:
            logger.warning(
                "[denoise] Missing library (%s). Skipping noise reduction.",
                e,
            )
            import shutil

            shutil.copy2(src, dst)

        except Exception as exc:
            logger.warning(
                "[denoise] Noise reduction failed (%s). "
                "Using normalized audio unchanged.",
                exc,
            )
            import shutil

            shutil.copy2(src, dst)

    # ------------------------------------------------------------------
    # Step 5a – conservative diarization-specific preprocessing
    # ------------------------------------------------------------------

    def _preprocess_for_diarization(self, src: Path, dst: Path) -> Optional[str]:
        """
        Create a diarization-optimised copy of the audio using FFmpeg.

        This preprocessing is applied ONLY to the audio used by the Pyannote
        speaker-diarization pipeline. Whisper transcription continues to use
        the denoised.wav produced by the main preprocessing chain.

        Filter chain (conservative — preserves voice characteristics):
        ─────────────────────────────────────────────────────────────────
        1. highpass=f=80
           Remove sub-bass desk thumps, HVAC hum, and handling noise below 80 Hz.
           Voices start at ≥85 Hz; this cut does not affect phonemes.

        2. equalizer=f=200:width_type=o:width=1.5:g=-2.5
           Attenuate conference-room resonance / "boxiness" centred at ~200 Hz.
           Reverb clusters here and makes distant voices sound similar to the
           near-mic speaker, hurting Pyannote's embedding discrimination.
           A -2.5 dB cut is conservative and does not alter voice identity.

        3. afftdn=nr=10:nf=-25:tn=1
           Adaptive FFT noise reduction at only 10 dB — below the threshold where
           NR introduces robotic phasing artifacts or harmonic distortion.
           Targets stationary background noise (fans, HVAC, projector noise).

        4. agate=range=0.08:threshold=0.015:ratio=1.4:attack=15:release=150
           Downward expander that attenuates the reverberant room tail during
           pauses in speech. attack=15ms / release=150ms are conservative
           enough not to clip the end of words or phonemes.

        5. loudnorm=I=-23:TP=-1.5:LRA=11:linear=true
           EBU R128 loudness normalisation. Distant room participants recorded
           at lower RMS (-35 dBFS) are brought up to roughly the same loudness
           as the near-mic speaker (-23 LUFS), giving Pyannote comparable signal
           energy for all voices in the meeting.

        Returns
        -------
        str | None
            Path to diarization_prepared.wav on success, or None on failure
            (caller falls back to normalised.wav in that case).
        """
        _DIARIZATION_FILTER = (
            "highpass=f=80,"
            "equalizer=f=200:width_type=o:width=1.5:g=-2.5,"
            "afftdn=nr=10:nf=-25:tn=1,"
            "agate=range=0.08:threshold=0.015:ratio=1.4:attack=15:release=150,"
            "loudnorm=I=-23:TP=-1.5:LRA=11:linear=true"
        )
        cmd = [
            self._ffmpeg,
            "-y",
            "-i", str(src),
            "-af", _DIARIZATION_FILTER,
            "-acodec", "pcm_s16le",
            "-ar", str(self.sample_rate),
            "-ac", "1",
            str(dst),
        ]
        try:
            self._run_ffmpeg(cmd, stage="diarization_preprocess")
            # Validate the output is non-trivial
            self._validate_wav(dst, stage="after_diarization_preprocess")
            logger.info(
                "[diarization_preprocess] ✓ diarization_prepared.wav written: %s",
                dst,
            )
            return str(dst)
        except Exception as exc:
            logger.warning(
                "[diarization_preprocess] FFmpeg filter chain failed (%s). "
                "Diarization will fall back to normalised.wav.",
                exc,
            )
            return None

    # ------------------------------------------------------------------
    # Step 5 – final duration probing with comprehensive diagnostics
    # ------------------------------------------------------------------

    def _probe_duration(self, wav_path: Path) -> float:
        """
        Probe the final duration of the preprocessed audio with full diagnostics.

        Returns
        -------
        float
            Duration in seconds

        Raises
        ------
        AudioPreprocessingError
            If duration is zero or negative, indicating preprocessing failure
        """
        try:
            import soundfile as sf  # type: ignore

            info = sf.info(str(wav_path))
            duration = float(info.duration)
            frames = int(info.frames)
            samplerate = int(info.samplerate)

            stat = wav_path.stat()

            logger.info(
                "======== FINAL PROBE ========\n"
                "File: %s\n"
                "  duration=%.3fs\n"
                "  frames=%d\n"
                "  samplerate=%d Hz\n"
                "  file_size=%.2f MB (%d bytes)",
                wav_path.name,
                duration,
                frames,
                samplerate,
                stat.st_size / (1024 * 1024),
                stat.st_size,
            )

            # Load waveform for detailed stats
            waveform, sr = sf.read(str(wav_path), dtype="float32")
            rms = np.sqrt(np.mean(waveform**2)) if waveform.size > 0 else 0.0
            min_val = float(np.min(waveform)) if waveform.size > 0 else 0.0
            max_val = float(np.max(waveform)) if waveform.size > 0 else 0.0

            logger.info(
                "Waveform:\n" "  shape=%s\n" "  RMS=%.6f\n" "  min=%.6f\n" "  max=%.6f",
                waveform.shape,
                rms,
                min_val,
                max_val,
            )

            if duration <= 0.0 or frames <= 0:
                logger.error(
                    "✗ PREPROCESSING FAILED: duration=%.3fs, frames=%d",
                    duration,
                    frames,
                )
                raise AudioPreprocessingError(
                    f"Final audio has invalid duration ({duration}s) or frames ({frames}). "
                    f"Preprocessing pipeline destroyed the audio. "
                    f"Check FFmpeg stderr logs above."
                )

            return duration

        except AudioPreprocessingError:
            raise
        except ImportError:
            logger.warning("[probe] soundfile not available — trying ffprobe fallback")

        # ffprobe fallback
        try:
            from backend.services.ai.utils import get_ffprobe_path

            ffprobe = get_ffprobe_path()
            cmd = [
                ffprobe,
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                str(wav_path),
            ]
            result = subprocess.run(cmd, capture_output=True, text=True, check=True)
            duration = float(result.stdout.strip())
            logger.info("[probe] ffprobe: duration=%.3fs", duration)

            if duration <= 0.0:
                raise AudioPreprocessingError(
                    f"ffprobe reports invalid duration ({duration}s). "
                    f"Preprocessing failed."
                )

            return duration

        except AudioPreprocessingError:
            raise
        except Exception as exc:
            logger.error("[probe] Could not probe duration: %s", exc)
            raise AudioPreprocessingError(
                f"Failed to probe audio duration: {exc}"
            ) from exc

    # ------------------------------------------------------------------
    # Step 6 – segmentation for long recordings
    # ------------------------------------------------------------------

    def _segment(
        self, wav_path: Path, work_dir: Path, total_duration: float
    ) -> List[AudioSegment]:
        """
        Split *wav_path* into overlapping chunks of ≤ max_segment_seconds.

        Uses FFmpeg's -ss / -t options for sample-accurate extraction.
        """
        segments_dir = work_dir / "segments"
        segments_dir.mkdir(exist_ok=True)

        step = self.max_segment_seconds - self.overlap_seconds
        if step <= 0:
            step = self.max_segment_seconds

        starts = list(np.arange(0, total_duration, step, dtype=float))

        audio_segments: List[AudioSegment] = []

        for idx, start in enumerate(starts):
            end = min(start + self.max_segment_seconds, total_duration)
            seg_duration = end - start
            seg_path = segments_dir / f"segment_{idx:04d}.wav"

            cmd = [
                self._ffmpeg,
                "-y",
                "-i",
                str(wav_path),
                "-ss",
                str(start),
                "-t",
                str(seg_duration),
                "-acodec",
                "pcm_s16le",
                "-ar",
                str(self.sample_rate),
                "-ac",
                "1",
                str(seg_path),
            ]
            self._run_ffmpeg(cmd, stage=f"segment_{idx}")

            audio_segments.append(
                AudioSegment(
                    index=idx,
                    path=str(seg_path),
                    start_seconds=start,
                    end_seconds=end,
                    duration_seconds=seg_duration,
                )
            )
            logger.debug(
                "Segment %d: %s – %s",
                idx,
                seconds_to_hhmmss(start),
                seconds_to_hhmmss(end),
            )

        logger.info(
            "Audio segmented into %d chunks (max %ds, overlap %ds)",
            len(audio_segments),
            self.max_segment_seconds,
            self.overlap_seconds,
        )
        return audio_segments

    # ------------------------------------------------------------------
    # FFmpeg runner with detailed error logging
    # ------------------------------------------------------------------

    def _run_ffmpeg(self, cmd: List[str], stage: str) -> None:
        """
        Execute an FFmpeg command and raise on failure.

        Logs the full command and any stderr for debugging.
        """
        logger.debug("[%s] FFmpeg command: %s", stage, " ".join(cmd))
        try:
            result = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=600,  # 10-minute hard limit per FFmpeg call
            )
            if result.returncode != 0:
                # Log stderr for debugging
                stderr_lines = result.stderr.split("\n")
                logger.error(
                    "[%s] FFmpeg failed (exit %d):\n%s",
                    stage,
                    result.returncode,
                    "\n".join(stderr_lines[-50:]),  # Last 50 lines of stderr
                )
                raise AudioPreprocessingError(
                    f"FFmpeg failed at stage '{stage}' "
                    f"(exit {result.returncode}):\n{result.stderr[-2000:]}"
                )
            logger.debug("[%s] FFmpeg succeeded", stage)
        except subprocess.TimeoutExpired as exc:
            raise AudioPreprocessingError(
                f"FFmpeg timed out at stage '{stage}'"
            ) from exc
        except FileNotFoundError as exc:
            raise AudioPreprocessingError(
                f"ffmpeg binary not found: {self._ffmpeg}"
            ) from exc
