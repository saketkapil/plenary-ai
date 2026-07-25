"""
backend/services/ai/preprocessing.py

Audio preprocessing module for the Plenary AI Meeting Processing Pipeline.

Responsibilities:
- Accept any supported media file (mp3, wav, m4a, mp4, mov)
- Convert to mono 16 kHz WAV via FFmpeg
- Apply noise reduction (noisereduce)
- Loudness normalisation (ffmpeg loudnorm filter)
- Silence trimming (ffmpeg silenceremove filter)
- Segment long recordings into overlapping chunks for Whisper

Public API:
    preprocessor = AudioPreprocessor()
    result: PreprocessingResult = preprocessor.process(input_path, work_dir)
"""

from __future__ import annotations

import logging
import math
import subprocess
from pathlib import Path
from typing import List, Optional

import numpy as np

from backend.config import settings
from backend.services.ai.models import AudioSegment, PreprocessingResult
from backend.services.ai.utils import get_ffmpeg_path, seconds_to_hhmmss, timed_stage

logger = logging.getLogger(__name__)

# Supported source extensions
SUPPORTED_EXTENSIONS = {".mp3", ".wav", ".m4a", ".mp4", ".mov", ".webm", ".ogg"}


class AudioPreprocessingError(Exception):
    """Raised when a preprocessing step fails unrecoverably."""


class AudioPreprocessor:
    """
    Converts any supported meeting media file to a clean mono 16 kHz WAV
    and optionally splits it into overlapping segments.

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
        self.max_segment_seconds = max_segment_seconds or settings.MAX_SEGMENT_LENGTH_SECONDS
        self.overlap_seconds = overlap_seconds or settings.SEGMENT_OVERLAP_SECONDS
        self._ffmpeg = get_ffmpeg_path()

    # ------------------------------------------------------------------
    # Public interface
    # ------------------------------------------------------------------

    def process(self, input_path: Path, work_dir: Path) -> PreprocessingResult:
        """
        Full preprocessing pipeline.

        Steps
        -----
        1. Validate input
        2. Extract / convert to mono WAV via FFmpeg
        3. Apply loudness normalisation
        4. Strip leading / trailing silence
        5. Apply noise reduction with noisereduce
        6. Segment if longer than max_segment_seconds

        Parameters
        ----------
        input_path : Path
            Path to the source media file.
        work_dir : Path
            Directory for all intermediate and output files.

        Returns
        -------
        PreprocessingResult
        """
        with timed_stage("preprocessing"):
            self._validate_input(input_path)

            # Ensure work_dir exists before any FFmpeg call writes into it
            work_dir.mkdir(parents=True, exist_ok=True)

            # Step 1 – convert to raw mono WAV
            raw_wav = work_dir / "raw.wav"
            self._convert_to_wav(input_path, raw_wav)

            # Step 2 – loudness normalisation + silence trim via FFmpeg
            normalised_wav = work_dir / "normalised.wav"
            self._normalise_and_trim(raw_wav, normalised_wav)

            # Step 3 – spectral noise reduction
            denoised_wav = work_dir / "denoised.wav"
            self._denoise(normalised_wav, denoised_wav)

            # Step 4 – probe final duration
            duration = self._probe_duration(denoised_wav)

            # Step 5 – segment if necessary
            segments: List[AudioSegment] = []
            if duration > self.max_segment_seconds:
                segments = self._segment(denoised_wav, work_dir, duration)

            logger.info(
                "Preprocessing complete — duration=%.1fs, segments=%d",
                duration, len(segments),
            )

            return PreprocessingResult(
                original_path=str(input_path),
                processed_path=str(denoised_wav),
                segments=segments,
                duration_seconds=duration,
                sample_rate=self.sample_rate,
                channels=1,
            )

    # ------------------------------------------------------------------
    # Step 1 – validation
    # ------------------------------------------------------------------

    def _validate_input(self, path: Path) -> None:
        if not path.exists():
            raise AudioPreprocessingError(f"Input file not found: {path}")
        suffix = path.suffix.lower()
        if suffix not in SUPPORTED_EXTENSIONS:
            raise AudioPreprocessingError(
                f"Unsupported format '{suffix}'. "
                f"Supported: {', '.join(sorted(SUPPORTED_EXTENSIONS))}"
            )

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
            "-y",                        # overwrite output
            "-i", str(src),              # input file
            "-vn",                       # no video stream
            "-acodec", "pcm_s16le",      # PCM 16-bit little-endian
            "-ar", str(self.sample_rate),# sample rate
            "-ac", "1",                  # mono
            str(dst),
        ]
        self._run_ffmpeg(cmd, stage="convert_to_wav")
        logger.debug("Converted '%s' → '%s'", src.name, dst.name)

    # ------------------------------------------------------------------
    # Step 3 – normalisation + silence trimming
    # ------------------------------------------------------------------

    def _normalise_and_trim(self, src: Path, dst: Path) -> None:
        """
        Apply EBU R128 loudness normalisation and trim leading/trailing
        silence using FFmpeg audio filters.

        Two-pass loudnorm is the correct approach for offline files; for
        simplicity we use the single-pass version (linear=true) which is
        accurate enough for speech.
        """
        # silenceremove: strip up to 1 s of silence at both ends
        silence_filter = (
            "silenceremove="
            "start_periods=1:start_silence=0.3:start_threshold=-50dB:"
            "stop_periods=-1:stop_silence=1.0:stop_threshold=-50dB"
        )
        # EBU R128 loudness normalisation targeting -23 LUFS
        loudnorm_filter = (
            "loudnorm=I=-23:TP=-1.5:LRA=11:linear=true"
        )
        af = f"{silence_filter},{loudnorm_filter}"

        cmd = [
            self._ffmpeg, "-y",
            "-i", str(src),
            "-af", af,
            "-acodec", "pcm_s16le",
            "-ar", str(self.sample_rate),
            "-ac", "1",
            str(dst),
        ]
        self._run_ffmpeg(cmd, stage="normalise_and_trim")
        logger.debug("Normalised and trimmed '%s' → '%s'", src.name, dst.name)

    # ------------------------------------------------------------------
    # Step 4 – spectral noise reduction
    # ------------------------------------------------------------------

    def _denoise(self, src: Path, dst: Path) -> None:
        """
        Apply noisereduce spectral subtraction.  Estimates noise profile from
        the first 0.5 s of the recording (typically room noise / AC hum before
        speech starts).

        Falls back to a plain copy if noisereduce is unavailable.
        """
        try:
            import soundfile as sf  # type: ignore
            import noisereduce as nr  # type: ignore

            audio, sr = sf.read(str(src), dtype="float32")
            # Use first 0.5 s as the noise profile
            noise_clip_len = min(int(sr * 0.5), len(audio))
            noise_clip = audio[:noise_clip_len]

            reduced = nr.reduce_noise(
                y=audio,
                sr=sr,
                y_noise=noise_clip,
                prop_decrease=0.75,
                stationary=False,
            )
            sf.write(str(dst), reduced, sr, subtype="PCM_16")
            logger.debug("Noise reduction applied: '%s' → '%s'", src.name, dst.name)

        except ImportError:
            logger.warning(
                "noisereduce or soundfile not available — skipping noise reduction"
            )
            import shutil
            shutil.copy2(src, dst)

        except Exception as exc:
            logger.warning(
                "Noise reduction failed (%s) — using normalised audio unchanged", exc
            )
            import shutil
            shutil.copy2(src, dst)

    # ------------------------------------------------------------------
    # Step 5 – probe duration
    # ------------------------------------------------------------------

    def _probe_duration(self, wav_path: Path) -> float:
        """Return the duration of *wav_path* in seconds using soundfile."""
        try:
            import soundfile as sf  # type: ignore
            info = sf.info(str(wav_path))
            return float(info.duration)
        except Exception:
            pass

        # ffprobe fallback
        try:
            from backend.services.ai.utils import get_ffprobe_path
            ffprobe = get_ffprobe_path()
            cmd = [
                ffprobe, "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                str(wav_path),
            ]
            result = subprocess.run(
                cmd, capture_output=True, text=True, check=True
            )
            return float(result.stdout.strip())
        except Exception as exc:
            logger.warning("Could not probe duration (%s) — defaulting to 0", exc)
            return 0.0

    # ------------------------------------------------------------------
    # Step 6 – segmentation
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

        starts = list(
            np.arange(0, total_duration, step, dtype=float)
        )

        audio_segments: List[AudioSegment] = []

        for idx, start in enumerate(starts):
            end = min(start + self.max_segment_seconds, total_duration)
            seg_duration = end - start
            seg_path = segments_dir / f"segment_{idx:04d}.wav"

            cmd = [
                self._ffmpeg, "-y",
                "-i", str(wav_path),
                "-ss", str(start),
                "-t", str(seg_duration),
                "-acodec", "pcm_s16le",
                "-ar", str(self.sample_rate),
                "-ac", "1",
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
    # FFmpeg runner
    # ------------------------------------------------------------------

    def _run_ffmpeg(self, cmd: List[str], stage: str) -> None:
        """Execute an FFmpeg command and raise on failure."""
        logger.debug("FFmpeg [%s]: %s", stage, " ".join(cmd))
        try:
            result = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=600,  # 10-minute hard limit per FFmpeg call
            )
            if result.returncode != 0:
                raise AudioPreprocessingError(
                    f"FFmpeg failed at stage '{stage}' "
                    f"(exit {result.returncode}):\n{result.stderr[-2000:]}"
                )
        except subprocess.TimeoutExpired as exc:
            raise AudioPreprocessingError(
                f"FFmpeg timed out at stage '{stage}'"
            ) from exc
        except FileNotFoundError as exc:
            raise AudioPreprocessingError(
                f"ffmpeg binary not found: {self._ffmpeg}"
            ) from exc
