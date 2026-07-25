"""
backend/services/ai/pipeline.py

MeetingProcessingPipeline — the top-level orchestrator.

Stages and DB status transitions
---------------------------------
UPLOADED
  ↓  (download + preprocessing)
PROCESSING  [progress=10]
  ↓  (Whisper transcription)
TRANSCRIBED [progress=40]
  ↓  (speaker diarization)
DIARIZED    [progress=65]
  ↓  (OCR)
OCR_COMPLETE [progress=80]
  ↓  (transcript cleaning + DB write)
COMPLETED   [progress=100]

On any unrecoverable error:
FAILED  (error_message set)

Public API:
    pipeline = MeetingProcessingPipeline()
    result: PipelineResult = pipeline.process_meeting(meeting_id)

The pipeline creates its own DB session so it can run in a background task
(FastAPI BackgroundTasks) without inheriting the request-scoped session.
"""

from __future__ import annotations

import json
import logging
import traceback
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from sqlalchemy.orm import Session

from backend.config import settings
from backend.database.database import SessionLocal
from backend.models.meeting import Meeting, MeetingStatus
from backend.services.ai.models import (
    OCRResult,
    PipelineResult,
    PreprocessingResult,
    TranscriptionResult,
    DiarizationResult,
)
from backend.services.ai.preprocessing import AudioPreprocessor
from backend.services.ai.transcription import TranscriptionService
from backend.services.ai.diarization import SpeakerDiarizationService
from backend.services.ai.ocr import OCRService
from backend.services.ai.transcript_processor import TranscriptProcessor
from backend.services.ai.utils import (
    TempWorkspace,
    download_meeting_file,
    safe_json_dumps,
    timed_stage,
)

logger = logging.getLogger(__name__)


class PipelineError(Exception):
    """Raised when the pipeline encounters an unrecoverable error."""


class MeetingProcessingPipeline:
    """
    Orchestrates all AI processing stages for a single meeting.

    Each stage is wrapped in a try/except:
    - Non-critical stages (diarization, OCR) catch their own errors, log a
      warning, and continue with degraded output.
    - Critical stages (preprocessing, transcription) re-raise so the pipeline
      fails fast and marks the meeting as FAILED.

    DB updates are committed after each stage so the client always sees
    up-to-date progress even if a later stage fails.
    """

    def __init__(self) -> None:
        self._preprocessor = AudioPreprocessor()
        self._transcription = TranscriptionService()
        self._diarization = SpeakerDiarizationService()
        self._ocr = OCRService()
        self._processor = TranscriptProcessor()

    # ------------------------------------------------------------------
    # Entry point
    # ------------------------------------------------------------------

    def process_meeting(self, meeting_id: int) -> Optional[PipelineResult]:
        """
        Run the full pipeline for *meeting_id*.

        Opens and closes its own DB session so this method is safe to call
        from FastAPI BackgroundTasks or a Celery worker.

        Returns the PipelineResult on success, or None on failure (DB is
        updated to FAILED in both error paths).
        """
        db: Session = SessionLocal()
        try:
            return self._run(meeting_id, db)
        except PipelineError as exc:
            self._mark_failed(meeting_id, db, str(exc))
            logger.error(
                "Pipeline FAILED for meeting %d: %s", meeting_id, exc
            )
            return None
        except Exception as exc:
            tb = traceback.format_exc()
            self._mark_failed(meeting_id, db, str(exc))
            logger.error(
                "Unexpected pipeline error for meeting %d:\n%s", meeting_id, tb
            )
            return None
        finally:
            db.close()

    # ------------------------------------------------------------------
    # Main pipeline flow
    # ------------------------------------------------------------------

    def _run(self, meeting_id: int, db: Session) -> PipelineResult:
        """Execute all stages in order, updating DB progress after each."""

        # ── 0. Load meeting ─────────────────────────────────────────────
        meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
        if not meeting:
            raise PipelineError(f"Meeting {meeting_id} not found in database")

        if not meeting.file_key:
            raise PipelineError(
                f"Meeting {meeting_id} has no uploaded file (file_key is null)"
            )

        logger.info(
            "Pipeline started — meeting_id=%d  file_key=%s",
            meeting_id, meeting.file_key,
        )

        with TempWorkspace(meeting_id) as ws:

            # ── 1. Download + preprocessing ─────────────────────────────
            self._update_status(
                meeting, db,
                status=MeetingStatus.PROCESSING,
                progress=5,
                started=True,
            )

            source_path = self._stage_download(meeting.file_key, ws.path)
            preprocessing_result = self._stage_preprocess(source_path, ws.path)

            self._update_status(meeting, db, progress=10)

            # ── 2. Transcription ─────────────────────────────────────────
            transcription_result = self._stage_transcribe(
                preprocessing_result, ws.path
            )
            self._update_status(
                meeting, db,
                status=MeetingStatus.TRANSCRIBED,
                progress=40,
            )

            # ── 3. Diarization ───────────────────────────────────────────
            diarization_result = self._stage_diarize(
                preprocessing_result.processed_path
            )
            self._update_status(
                meeting, db,
                status=MeetingStatus.DIARIZED,
                progress=65,
            )

            # ── 4. OCR ───────────────────────────────────────────────────
            ocr_result = self._stage_ocr(source_path, ws.subdir("ocr"))
            self._update_status(
                meeting, db,
                status=MeetingStatus.OCR_COMPLETE,
                progress=80,
            )

            # ── 5. Transcript cleaning ───────────────────────────────────
            speaker_segments = self._diarization.merge_with_transcript(
                diarization_result, transcription_result
            )
            processing_result = self._processor.process(speaker_segments)
            self._update_status(meeting, db, progress=90)

            # ── 6. Persist outputs ───────────────────────────────────────
            result = self._stage_persist(
                meeting=meeting,
                db=db,
                preprocessing=preprocessing_result,
                transcription=transcription_result,
                ocr=ocr_result,
                clean_transcript=processing_result.clean_text,
                speaker_paragraphs=[p.model_dump() for p in processing_result.paragraphs],
            )

        logger.info(
            "Pipeline COMPLETED — meeting_id=%d  duration=%.1fs  language=%s",
            meeting_id, result.duration, result.language,
        )
        return result

    # ------------------------------------------------------------------
    # Individual stage methods
    # ------------------------------------------------------------------

    def _stage_download(self, file_key: str, work_dir: Path) -> Path:
        logger.info("[download] Downloading '%s'", file_key)
        with timed_stage("download"):
            try:
                return download_meeting_file(file_key, work_dir)
            except Exception as exc:
                raise PipelineError(
                    f"Failed to download meeting file '{file_key}': {exc}"
                ) from exc

    def _stage_preprocess(
        self, source_path: Path, work_dir: Path
    ) -> PreprocessingResult:
        logger.info("[preprocessing] Processing '%s'", source_path.name)
        try:
            return self._preprocessor.process(source_path, work_dir)
        except Exception as exc:
            raise PipelineError(
                f"Audio preprocessing failed: {exc}"
            ) from exc

    def _stage_transcribe(
        self,
        preprocessing: PreprocessingResult,
        work_dir: Path,
    ) -> TranscriptionResult:
        logger.info("[transcription] Running Whisper")
        try:
            audio_path = Path(preprocessing.processed_path)
            segments = preprocessing.segments if preprocessing.segments else None
            return self._transcription.transcribe(
                audio_path=audio_path,
                segments=segments,
            )
        except Exception as exc:
            raise PipelineError(f"Transcription failed: {exc}") from exc

    def _stage_diarize(self, audio_path: str) -> DiarizationResult:
        logger.info("[diarization] Running speaker diarization")
        # Non-critical: degraded output (single-speaker) on failure
        try:
            return self._diarization.diarize(Path(audio_path))
        except Exception as exc:
            logger.warning(
                "[diarization] Failed (%s) — continuing with single-speaker fallback",
                exc,
            )
            return DiarizationResult(segments=[], num_speakers=1)

    def _stage_ocr(self, source_path: Path, ocr_work_dir: Path) -> OCRResult:
        logger.info("[ocr] Extracting text from video frames")
        # Non-critical: empty result on failure
        try:
            return self._ocr.extract(source_path, ocr_work_dir)
        except Exception as exc:
            logger.warning("[ocr] Failed (%s) — continuing without OCR", exc)
            return OCRResult(
                frames=[],
                engine_used="none",
                total_frames_sampled=0,
                frames_with_text=0,
            )

    def _stage_persist(
        self,
        meeting: Meeting,
        db: Session,
        preprocessing: PreprocessingResult,
        transcription: TranscriptionResult,
        ocr: OCRResult,
        clean_transcript: str,
        speaker_paragraphs: list,
    ) -> PipelineResult:
        """Write all AI outputs to the DB and mark the meeting as COMPLETED."""
        logger.info("[persist] Saving AI outputs for meeting %d", meeting.id)

        ocr_list = [
            {"timestamp": f.timestamp, "text": f.text}
            for f in ocr.frames
        ]

        meeting.language = transcription.language
        meeting.duration = preprocessing.duration_seconds
        meeting.raw_transcript = transcription.raw_text
        meeting.transcript = clean_transcript
        meeting.speaker_transcript = safe_json_dumps(speaker_paragraphs)
        meeting.ocr_results = safe_json_dumps(ocr_list)
        meeting.status = MeetingStatus.COMPLETED.value
        meeting.progress = 100
        meeting.processing_completed_at = datetime.now(timezone.utc)

        db.commit()
        db.refresh(meeting)

        return PipelineResult(
            meeting_id=meeting.id,
            duration=preprocessing.duration_seconds,
            language=transcription.language,
            raw_transcript=transcription.raw_text,
            transcript=clean_transcript,
            speaker_transcript=speaker_paragraphs,
            ocr_results=ocr_list,
            status="COMPLETED",
        )

    # ------------------------------------------------------------------
    # DB helpers
    # ------------------------------------------------------------------

    def _update_status(
        self,
        meeting: Meeting,
        db: Session,
        status: Optional[MeetingStatus] = None,
        progress: Optional[int] = None,
        started: bool = False,
    ) -> None:
        """Commit a lightweight status / progress update."""
        if status is not None:
            meeting.status = status.value
            logger.info(
                "[pipeline] meeting_id=%d → %s (%d%%)",
                meeting.id, status.value, progress or meeting.progress,
            )
        if progress is not None:
            meeting.progress = progress
        if started:
            meeting.processing_started_at = datetime.now(timezone.utc)
        db.commit()

    def _mark_failed(
        self, meeting_id: int, db: Session, reason: str
    ) -> None:
        """Unconditionally mark a meeting as FAILED with an error message."""
        try:
            meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
            if meeting:
                meeting.status = MeetingStatus.FAILED.value
                meeting.error_message = reason[:2000]   # truncate to column limit
                meeting.processing_completed_at = datetime.now(timezone.utc)
                db.commit()
                logger.info(
                    "Meeting %d marked as FAILED: %s", meeting_id, reason[:200]
                )
        except Exception as db_exc:
            logger.error(
                "Could not mark meeting %d as FAILED: %s", meeting_id, db_exc
            )


# ---------------------------------------------------------------------------
# Module-level convenience function for BackgroundTasks
# ---------------------------------------------------------------------------

def run_pipeline_background(meeting_id: int) -> None:
    """
    Top-level function to hand to FastAPI BackgroundTasks.

    Creates a fresh pipeline instance per call so module-level model caches
    (Whisper, pyannote) remain shared but per-request state is isolated.

    Usage in a route::

        background_tasks.add_task(run_pipeline_background, meeting.id)
    """
    logger.info("Background pipeline task starting for meeting_id=%d", meeting_id)
    pipeline = MeetingProcessingPipeline()
    pipeline.process_meeting(meeting_id)
    logger.info("Background pipeline task finished for meeting_id=%d", meeting_id)
