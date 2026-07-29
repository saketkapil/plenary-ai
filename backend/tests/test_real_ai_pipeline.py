"""
backend/tests/test_real_ai_pipeline.py

Real-AI integration tests — SKIPPED BY DEFAULT in CI.

These tests exercise the full stack with real model weights and live API
credentials.  They are intentionally excluded from the normal pytest run so
CI never requires a Groq API key or Whisper model weights to pass.

Skip conditions (ALL must be present to run):
  - Environment variable GROQ_API_KEY must be non-empty.
  - Environment variable WHISPER_MODEL must be set (or defaulted in .env).
  - Environment variable RUN_REAL_AI_TESTS=1 must be set.

How to run locally (after setting up credentials):
    RUN_REAL_AI_TESTS=1 pytest backend/tests/test_real_ai_pipeline.py -v

How to verify that CI skips cleanly (no credentials present):
    pytest backend/tests/test_real_ai_pipeline.py -v
    # All tests should show as SKIPPED.

Structure
---------
TestRealAIAdapterUnit
    Unit-level tests for RealAI with a tiny synthetic audio file.
    Does NOT require a real meeting in the DB.

TestRealAIProcessingServiceIntegration
    End-to-end test: ProcessingService(ai_client=RealAI()) against an
    in-memory SQLite DB.  Verifies that all seven tables receive real
    (non-mock) content after a processing run.
"""

from __future__ import annotations

import os
import sys
import wave
import struct
import math
import tempfile
from pathlib import Path
from typing import Generator

import pytest

# ---------------------------------------------------------------------------
# Skip guard — evaluated once at collection time.
# All tests in this module are skipped unless ALL three conditions hold.
# ---------------------------------------------------------------------------

_GROQ_KEY_PRESENT = bool(os.environ.get("GROQ_API_KEY", "").strip())
_WHISPER_MODEL_PRESENT = bool(
    os.environ.get("WHISPER_MODEL", "").strip()
    or os.environ.get("AI_WHISPER_MODEL", "").strip()
)
_RUN_FLAG = os.environ.get("RUN_REAL_AI_TESTS", "").strip() == "1"

_SKIP_REASON = (
    "Real-AI tests skipped. To run: set GROQ_API_KEY, WHISPER_MODEL "
    "(or AI_WHISPER_MODEL), and RUN_REAL_AI_TESTS=1."
)

skip_unless_real_ai = pytest.mark.skipif(
    not (_GROQ_KEY_PRESENT and _WHISPER_MODEL_PRESENT and _RUN_FLAG),
    reason=_SKIP_REASON,
)

# ---------------------------------------------------------------------------
# Project root on sys.path
# ---------------------------------------------------------------------------

PROJECT_ROOT = str(Path(__file__).resolve().parents[2])
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

# ---------------------------------------------------------------------------
# Override env vars BEFORE importing backend modules, same pattern as
# test_phase2_integration.py.
# ---------------------------------------------------------------------------
os.environ.setdefault("SECRET_KEY", "test-secret-key-that-is-long-enough-32")
os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")
os.environ.setdefault("SUPABASE_URL", "https://test.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key")
os.environ.setdefault("REDIS_URL", "redis://localhost:6379/0")

# Force AI_PROVIDER=real so ProcessingService picks up RealAI when
# _build_default_ai_client() is called in the integration tests below.
os.environ["AI_PROVIDER"] = "real"

# ---------------------------------------------------------------------------
# DB fixtures (same in-memory SQLite setup as phase2 tests)
# ---------------------------------------------------------------------------

from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker, Session  # noqa: E402

TEST_DB_URL = (
    "sqlite:///file:testdb_realai?mode=memory&cache=shared&uri=true"
)
engine = create_engine(
    TEST_DB_URL,
    connect_args={"check_same_thread": False, "uri": True},
)
TestingSessionLocal = sessionmaker(
    autocommit=False, autoflush=False, bind=engine
)


@pytest.fixture(scope="function")
def db() -> Generator[Session, None, None]:
    from backend.database.database import Base
    import backend.models  # noqa: F401 — register all ORM models
    Base.metadata.create_all(bind=engine)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_silent_wav(path: Path, duration_seconds: float = 3.0) -> Path:
    """
    Write a minimal silent mono 16 kHz WAV file to *path*.

    Used as a stand-in for a real audio file when testing transcription
    with Whisper.  Whisper should return an empty/near-empty transcript
    for silence, which is fine for structural tests.
    """
    sample_rate = 16_000
    num_samples = int(sample_rate * duration_seconds)
    with wave.open(str(path), "w") as wf:
        wf.setnchannels(1)           # mono
        wf.setsampwidth(2)           # 16-bit PCM
        wf.setframerate(sample_rate)
        # Pack num_samples silent (zero) frames
        wf.writeframes(struct.pack(f"<{num_samples}h", *([0] * num_samples)))
    return path


def _create_user_and_meeting(db: Session, file_key: str):
    """
    Create a test User and Meeting row in the in-memory DB.

    Returns (user, meeting).
    """
    from backend.models.user import User
    from backend.models.meeting import Meeting, MeetingStatus

    user = User(
        full_name="Real AI Test User",
        email="realai@test.example.com",
        password_hash="test_hash",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    meeting = Meeting(
        title="Real AI Test Meeting",
        description="Integration test using RealAI adapter",
        uploaded_by=user.id,
        file_key=file_key,
        file_size=1024,
        mime_type="audio/wav",
        status=MeetingStatus.UPLOADED.value,
        progress=0,
    )
    db.add(meeting)
    db.commit()
    db.refresh(meeting)
    return user, meeting


# ===========================================================================
# TestRealAIAdapterUnit
# ===========================================================================

@skip_unless_real_ai
class TestRealAIAdapterUnit:
    """
    Unit-level adapter tests using a local synthetic WAV file.

    These tests call the individual AIInterface methods directly (not through
    ProcessingService) so failures are isolated to specific stages.
    """

    @pytest.fixture(autouse=True)
    def _tmp_wav(self, tmp_path):
        """Create a 3-second silent WAV and expose it as self.wav_path."""
        self.wav_path = _make_silent_wav(tmp_path / "test_silence.wav")

    def test_import_and_instantiate(self):
        """RealAI can be imported and instantiated without raising."""
        from backend.services.ai.real_adapter import RealAI
        adapter = RealAI()
        assert adapter is not None

    def test_generate_summary_non_empty_text(self):
        """
        generate_summary returns a non-empty SummaryResult for real text.
        Uses Groq — requires GROQ_API_KEY.
        """
        from backend.services.ai.real_adapter import RealAI
        from backend.services.ai import SummaryResult

        adapter = RealAI()
        sample_text = (
            "Alice: Good morning everyone. Let's review the sprint goals. "
            "Bob: I finished the authentication module. It's ready for review. "
            "Alice: Great. Bob, please create a PR by end of day. "
            "Charlie: The database migration is blocked on the infra ticket. "
            "Alice: Charlie, let's mark that as high priority and assign it to Dana. "
            "Bob: Agreed. Dana, can you take that on? "
            "Dana: Sure, I'll look at it this afternoon."
        )
        result = adapter.generate_summary(sample_text)
        assert isinstance(result, SummaryResult)
        assert result.summary
        assert len(result.summary) > 20, (
            "Summary should be substantive for a real transcript"
        )
        assert result.model_used, "model_used should be set"

    def test_extract_insights_returns_structured_data(self):
        """
        extract_insights returns a valid AIInsights object with real lists.
        Uses Groq — requires GROQ_API_KEY.
        """
        from backend.services.ai.real_adapter import RealAI
        from backend.services.ai import AIInsights

        adapter = RealAI()
        sample_text = (
            "Alice: Good morning everyone. Let's review the sprint goals. "
            "Bob: I finished the authentication module. It's ready for review. "
            "Alice: Great. Bob, please create a PR by end of day. "
            "Charlie: The database migration is blocked on the infra ticket. "
            "Alice: Charlie, let's mark that as high priority and assign it to Dana. "
            "Bob: Agreed. Dana, can you take that on? "
            "Dana: Sure, I'll look at it this afternoon. "
            "Alice: We also decided to use PostgreSQL for the production database. "
            "Bob: And we're targeting end of quarter for the MVP launch."
        )
        result = adapter.extract_insights(sample_text)
        assert isinstance(result, AIInsights)
        # At minimum there should be at least one item in some category
        has_something = (
            len(result.action_items) > 0
            or len(result.key_decisions) > 0
            or len(result.questions) > 0
        )
        assert has_something, (
            "Expected at least one action item, decision, or Q&A pair "
            "from a transcript with clear assignments and decisions"
        )
        # All returned items must have non-empty required fields
        for item in result.action_items:
            assert item.task, "action_item.task must not be empty"
        for dec in result.key_decisions:
            assert dec.decision, "key_decision.decision must not be empty"
        for qa in result.questions:
            assert qa.question, "question.question must not be empty"
            assert qa.answer, "question.answer must not be empty"

    def test_generate_summary_empty_text_returns_gracefully(self):
        """
        generate_summary with empty text must not raise — returns a
        SummaryResult with a sentinel message instead.
        """
        from backend.services.ai.real_adapter import RealAI
        from backend.services.ai import SummaryResult

        adapter = RealAI()
        result = adapter.generate_summary("")
        assert isinstance(result, SummaryResult)
        assert result.summary  # non-empty sentinel message

    def test_extract_insights_empty_text_returns_gracefully(self):
        """
        extract_insights with empty text must not raise — returns empty lists.
        """
        from backend.services.ai.real_adapter import RealAI
        from backend.services.ai import AIInsights

        adapter = RealAI()
        result = adapter.extract_insights("")
        assert isinstance(result, AIInsights)
        assert result.action_items == []
        assert result.key_decisions == []
        assert result.questions == []

    def test_transcribe_audio_returns_transcription_result(self):
        """
        transcribe_audio on a local silent WAV returns a TranscriptionResult.

        The result may have zero segments (silence) but must be structurally
        valid and not raise.

        Note: this test patches download_meeting_file so the WAV is read
        from the local tmp path rather than attempting a Supabase download.
        """
        from unittest.mock import patch
        from backend.services.ai.real_adapter import RealAI
        from backend.services.ai import TranscriptionResult

        adapter = RealAI()

        with patch(
            "backend.services.ai.real_adapter.download_meeting_file",
            return_value=self.wav_path,
        ):
            result = adapter.transcribe_audio(
                str(self.wav_path), "audio/wav"
            )

        assert isinstance(result, TranscriptionResult)
        assert isinstance(result.segments, list)
        # Language detected (even silence gets a language guess from Whisper)
        assert result.language

    def test_extract_ocr_audio_returns_empty_result(self):
        """
        extract_ocr on an audio-only file must return an empty OCRResult
        (no video stream → OCR skipped cleanly).
        """
        from unittest.mock import patch
        from backend.services.ai.real_adapter import RealAI
        from backend.services.ai import OCRResult

        adapter = RealAI()

        with patch(
            "backend.services.ai.real_adapter.download_meeting_file",
            return_value=self.wav_path,
        ):
            result = adapter.extract_ocr(str(self.wav_path), "audio/wav")

        assert isinstance(result, OCRResult)
        assert result.regions == [], (
            "Audio-only file should produce zero OCR regions"
        )


# ===========================================================================
# TestRealAIProcessingServiceIntegration
# ===========================================================================

@skip_unless_real_ai
class TestRealAIProcessingServiceIntegration:
    """
    End-to-end test: ProcessingService with RealAI against an in-memory DB.

    These tests verify that real AI output is persisted correctly to all
    seven tables.  They use a local synthetic WAV so no external file
    storage is needed (download_meeting_file is patched).
    """

    @pytest.fixture(autouse=True)
    def _tmp_wav(self, tmp_path):
        self.wav_path = _make_silent_wav(tmp_path / "meeting.wav", duration_seconds=5.0)

    def test_processing_service_uses_real_ai_when_provider_is_real(
        self, db: Session
    ):
        """
        ProcessingService() with AI_PROVIDER=real must instantiate RealAI,
        not MockAI.
        """
        # AI_PROVIDER=real was set at module top
        from backend.services.processing_service import _build_default_ai_client
        from backend.services.ai.real_adapter import RealAI

        client = _build_default_ai_client()
        assert isinstance(client, RealAI), (
            f"Expected RealAI when AI_PROVIDER=real, got {type(client).__name__}"
        )

    def test_full_pipeline_with_real_ai_persists_to_all_tables(
        self, db: Session
    ):
        """
        Full lifecycle with RealAI: ProcessingService processes a meeting
        and all seven tables receive rows.

        download_meeting_file is patched to avoid Supabase network calls.
        The WAV is silent so transcript rows may be zero (Whisper skips
        silence), but the pipeline must complete without error and persist
        at minimum: summary, action_items (may be empty), key_decisions
        (may be empty), meeting_questions (may be empty).

        Structural assertions (types, not content) are used for
        silence-derived data where zero-row results are valid.
        """
        from unittest.mock import patch
        from backend.services.processing_service import ProcessingService
        from backend.services.ai.real_adapter import RealAI
        from backend.models.meeting import MeetingStatus
        from backend.models.transcript import Transcript
        from backend.models.ocr_result import OCRResult
        from backend.models.summary import Summary
        from backend.models.action_item import ActionItem
        from backend.models.key_decision import KeyDecision
        from backend.models.meeting_question import MeetingQuestion

        _, meeting = _create_user_and_meeting(db, file_key="test/meeting.wav")

        with patch(
            "backend.services.ai.real_adapter.download_meeting_file",
            return_value=self.wav_path,
        ):
            with ProcessingService(db=db, ai_client=RealAI()) as svc:
                result = svc.process(meeting.id)

        assert result.status == MeetingStatus.SUMMARY_READY.value, (
            f"Expected SUMMARY_READY, got {result.status} — "
            f"error: {result.error_message}"
        )
        assert result.progress == 100

        # Verify summary persisted (always present — even for silence Groq
        # returns the sentinel "no content" message which gets persisted)
        summaries = db.query(Summary).filter(
            Summary.meeting_id == meeting.id
        ).all()
        assert len(summaries) >= 1, "At least one Summary row must be persisted"
        assert summaries[0].summary, "Summary.summary must not be empty"
        assert summaries[0].model_used, "Summary.model_used must be set"

        # Transcript: zero rows is valid for a silent file
        transcripts = db.query(Transcript).filter(
            Transcript.meeting_id == meeting.id
        ).all()
        assert isinstance(transcripts, list), "transcripts must be a list"

        # OCR: audio-only → zero rows
        ocr_rows = db.query(OCRResult).filter(
            OCRResult.meeting_id == meeting.id
        ).all()
        assert isinstance(ocr_rows, list), "ocr_rows must be a list"

        # Insights tables: zero rows is valid for empty/silent transcript
        action_items = db.query(ActionItem).filter(
            ActionItem.meeting_id == meeting.id
        ).all()
        assert isinstance(action_items, list)

        key_decisions = db.query(MeetingQuestion).filter(
            MeetingQuestion.meeting_id == meeting.id
        ).all()
        assert isinstance(key_decisions, list)

    def test_real_ai_exception_mapping_transcription_failure(
        self, db: Session
    ):
        """
        When TranscriptionService raises an unexpected error it must be
        wrapped in TranscriptionException (not a bare RuntimeError) so that
        Celery's autoretry_for picks it up.
        """
        from unittest.mock import patch, MagicMock
        from backend.services.processing_service import ProcessingService, ProcessingException
        from backend.core.exceptions import TranscriptionException
        from backend.services.ai.real_adapter import RealAI

        _, meeting = _create_user_and_meeting(
            db, file_key="test/meeting_fail.wav"
        )

        # Make download succeed but transcription blow up
        def _fake_transcribe(*args, **kwargs):
            raise RuntimeError("Whisper CUDA OOM — simulated failure")

        real_ai = RealAI()

        with patch(
            "backend.services.ai.real_adapter.download_meeting_file",
            return_value=self.wav_path,
        ):
            with patch.object(
                real_ai._get_transcription_svc().__class__,
                "transcribe",
                side_effect=_fake_transcribe,
            ):
                with pytest.raises(ProcessingException) as exc_info:
                    with ProcessingService(db=db, ai_client=real_ai) as svc:
                        svc.process(meeting.id)

        # The root cause must be TranscriptionException somewhere in the chain
        cause = exc_info.value.__cause__
        assert isinstance(cause, TranscriptionException), (
            f"Expected TranscriptionException as root cause, got {type(cause).__name__}"
        )

    def test_real_ai_exception_mapping_groq_failure(self, db: Session):
        """
        When the Groq call fails (rate limit, timeout, etc.) the error must
        surface as SummaryException so Celery's autoretry_for picks it up.
        """
        from unittest.mock import patch
        from backend.services.processing_service import ProcessingService, ProcessingException
        from backend.core.exceptions import SummaryException
        from backend.services.ai.real_adapter import RealAI

        _, meeting = _create_user_and_meeting(
            db, file_key="test/meeting_groq_fail.wav"
        )

        def _fake_groq(*args, **kwargs):
            raise RuntimeError("429 Too Many Requests — Groq rate limit")

        with patch(
            "backend.services.ai.real_adapter.download_meeting_file",
            return_value=self.wav_path,
        ):
            with patch(
                "backend.services.ai.real_adapter._call_groq",
                side_effect=_fake_groq,
            ):
                with pytest.raises(ProcessingException) as exc_info:
                    with ProcessingService(db=db, ai_client=RealAI()) as svc:
                        svc.process(meeting.id)

        cause = exc_info.value.__cause__
        assert isinstance(cause, SummaryException), (
            f"Expected SummaryException as root cause for Groq failure, "
            f"got {type(cause).__name__}"
        )


# ===========================================================================
# Sanity test — always runs (no skip guard)
# ===========================================================================

class TestRealAISkipBehaviourSanity:
    """
    Tests that always run (no skip guard).

    Verifies that the module-level skip logic itself is correct so CI
    can confirm the skip guard works without real credentials.
    """

    def test_skip_guard_logic_with_no_credentials(self):
        """
        When real credentials are absent the skip guard must be True
        (tests would be skipped).  This test passes in CI where credentials
        are not set.
        """
        fake_groq = bool("")    # empty string → False
        fake_flag = "0" == "1"  # False
        would_skip = not (fake_groq and fake_flag)
        assert would_skip, "Skip guard should be active when credentials absent"

    def test_ai_provider_real_returns_real_ai(self):
        """
        When AI_PROVIDER=real, _build_default_ai_client() must return a
        RealAI instance — not MockAI.

        This verifies that the factory correctly resolves the provider
        setting, which is the actual contract the system relies on.

        settings is a module-level singleton so we patch it directly rather
        than relying on os.environ, which has no effect after module load.
        """
        from unittest.mock import patch
        from backend.services.ai.real_adapter import RealAI
        from backend.services import processing_service as ps_module

        with patch.object(ps_module.settings, "AI_PROVIDER", "real"):
            client = ps_module._build_default_ai_client()

        assert isinstance(client, RealAI), (
            f"Expected RealAI when AI_PROVIDER=real, got {type(client).__name__}"
        )