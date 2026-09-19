"""
Unit tests for Expected Speakers diarization guidance and audio preprocessing.
"""

import tempfile
import wave
import struct
from pathlib import Path
from unittest.mock import MagicMock, patch
import pytest
from pydantic import ValidationError

from backend.schemas.meeting import MeetingCreate, MeetingResponse
from backend.services.ai.diarization import SpeakerDiarizationService
from backend.services.ai.models import PreprocessingResult, DiarizationResult
from backend.services.ai.preprocessing import AudioPreprocessor


class TestExpectedSpeakersGuidance:
    """Tests that expected_speakers is translated correctly into Pyannote constraints."""

    def test_auto_detect_when_expected_speakers_is_none(self):
        svc = SpeakerDiarizationService()
        with patch.object(svc, "_run_diarization") as mock_run:
            mock_run.return_value = DiarizationResult(segments=[], num_speakers=1)
            svc.diarize(
                Path("dummy.wav"),
                expected_speakers=None,
            )
            mock_run.assert_called_once_with(
                Path("dummy.wav"),
                num_speakers=None,
                min_speakers=None,
                max_speakers=None,
            )

    def test_expected_speakers_single_speaker(self):
        svc = SpeakerDiarizationService()
        with patch.object(svc, "_run_diarization") as mock_run:
            mock_run.return_value = DiarizationResult(segments=[], num_speakers=1)
            svc.diarize(
                Path("dummy.wav"),
                expected_speakers=1,
            )
            mock_run.assert_called_once_with(
                Path("dummy.wav"),
                num_speakers=None,
                min_speakers=1,
                max_speakers=2,
            )

    def test_expected_speakers_two_speakers(self):
        svc = SpeakerDiarizationService()
        with patch.object(svc, "_run_diarization") as mock_run:
            mock_run.return_value = DiarizationResult(segments=[], num_speakers=2)
            svc.diarize(
                Path("dummy.wav"),
                expected_speakers=2,
            )
            mock_run.assert_called_once_with(
                Path("dummy.wav"),
                num_speakers=None,
                min_speakers=2,
                max_speakers=4,
            )

    def test_expected_speakers_multiple_speakers(self):
        svc = SpeakerDiarizationService()
        with patch.object(svc, "_run_diarization") as mock_run:
            mock_run.return_value = DiarizationResult(segments=[], num_speakers=4)
            svc.diarize(
                Path("dummy.wav"),
                expected_speakers=4,
            )
            # 4 speakers -> min_speakers = max(2, 4-1) = 3, max_speakers = 4 + 2 = 6
            mock_run.assert_called_once_with(
                Path("dummy.wav"),
                num_speakers=None,
                min_speakers=3,
                max_speakers=6,
            )

    def test_explicit_num_speakers_overrides_expected_speakers(self):
        svc = SpeakerDiarizationService()
        with patch.object(svc, "_run_diarization") as mock_run:
            mock_run.return_value = DiarizationResult(segments=[], num_speakers=3)
            svc.diarize(
                Path("dummy.wav"),
                num_speakers=3,
                expected_speakers=5,
            )
            mock_run.assert_called_once_with(
                Path("dummy.wav"),
                num_speakers=3,
                min_speakers=None,
                max_speakers=None,
            )

    def test_run_diarization_accepts_max_speakers(self):
        svc = SpeakerDiarizationService()
        mock_pipeline = MagicMock()
        mock_annotation = MagicMock()
        mock_annotation.speaker_diarization.itertracks.return_value = []
        mock_pipeline.return_value = mock_annotation

        with patch("backend.services.ai.diarization._get_pipeline", return_value=mock_pipeline), \
             patch("backend.services.ai.diarization._load_audio_as_waveform_dict", return_value={"waveform": MagicMock(), "sample_rate": 16000}):
            result = svc._run_diarization(
                Path("dummy.wav"),
                num_speakers=None,
                min_speakers=2,
                max_speakers=5,
            )
            assert isinstance(result, DiarizationResult)
            _, kwargs = mock_pipeline.call_args
            assert kwargs.get("min_speakers") == 2
            assert kwargs.get("max_speakers") == 5


class TestMeetingSchemaValidation:
    """Tests Pydantic validation on expected_speakers field."""

    def test_valid_expected_speakers(self):
        m = MeetingCreate(title="Test Meeting", expected_speakers=4)
        assert m.expected_speakers == 4

    def test_none_expected_speakers_allowed(self):
        m = MeetingCreate(title="Test Meeting", expected_speakers=None)
        assert m.expected_speakers is None

    def test_default_is_none(self):
        m = MeetingCreate(title="Test Meeting")
        assert m.expected_speakers is None

    def test_reject_zero_expected_speakers(self):
        with pytest.raises(ValidationError):
            MeetingCreate(title="Test Meeting", expected_speakers=0)

    def test_reject_negative_expected_speakers(self):
        with pytest.raises(ValidationError):
            MeetingCreate(title="Test Meeting", expected_speakers=-1)

    def test_reject_excessive_expected_speakers(self):
        with pytest.raises(ValidationError):
            MeetingCreate(title="Test Meeting", expected_speakers=51)


class TestPreprocessingForDiarization:
    """Tests conservative audio preprocessing for diarization."""

    @pytest.fixture
    def synthetic_wav(self, tmp_path):
        """Generate a 1-second 16kHz mono synthetic tone WAV."""
        wav_path = tmp_path / "test_input.wav"
        sample_rate = 16000
        duration = 1.0  # seconds
        num_samples = int(sample_rate * duration)

        with wave.open(str(wav_path), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)  # 16-bit
            wf.setframerate(sample_rate)
            # Write a simple sine wave at 440 Hz
            import math
            frames = bytearray()
            for i in range(num_samples):
                val = int(10000 * math.sin(2 * math.pi * 440 * i / sample_rate))
                frames.extend(struct.pack("<h", val))
            wf.writeframes(frames)

        return wav_path

    def test_preprocess_for_diarization_generates_valid_wav(self, synthetic_wav, tmp_path):
        preprocessor = AudioPreprocessor()
        out_wav = tmp_path / "diarization_prepared.wav"
        result_path = preprocessor._preprocess_for_diarization(synthetic_wav, out_wav)

        assert result_path is not None
        assert Path(result_path).exists()
        assert Path(result_path).stat().st_size > 0

        # Verify output WAV header
        with wave.open(result_path, "rb") as wf:
            assert wf.getnchannels() == 1
            assert wf.getframerate() == 16000
            assert wf.getsampwidth() == 2
            dur = wf.getnframes() / float(wf.getframerate())
            assert 0.9 <= dur <= 1.1

    def test_preprocess_for_diarization_fallback_on_invalid_file(self, tmp_path):
        preprocessor = AudioPreprocessor()
        bad_src = tmp_path / "nonexistent.wav"
        out_wav = tmp_path / "diarization_prepared.wav"

        result_path = preprocessor._preprocess_for_diarization(bad_src, out_wav)
        assert result_path is None
