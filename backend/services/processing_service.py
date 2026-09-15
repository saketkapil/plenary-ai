"""
services/processing_service.py

Processing orchestration service for meeting AI processing.

This is the single orchestrator for the complete meeting processing lifecycle:
1. Load & Validate the meeting
2. Update status/progress through the lifecycle
3. Call AI services (via interface, not implementation)
4. Persist all AI outputs to the database
5. Handle failures gracefully

No API endpoint should perform these steps directly — they must all go through
this service. This ensures consistent processing behavior across the entire app.

Lifecycle States:
    UPLOADED (0%) → QUEUED (10%) → PROCESSING (35%) → TRANSCRIBED (60%)
    → EMBEDDING_COMPLETE (80%) → SUMMARY_READY (100%)
    OR
    FAILED (current progress preserved)

Usage:
    service = ProcessingService()
    service.process(meeting_id)

"""
from datetime import datetime
import logging
from typing import Optional

from sqlalchemy.orm import Session

from backend.database.database import get_db_sync
from backend.models.meeting import Meeting, MeetingStatus
from backend.models.transcript import Transcript
from backend.models.ocr_result import OCRResult
from backend.models.summary import Summary
from backend.models.action_item import ActionItem
from backend.models.key_decision import KeyDecision
from backend.models.meeting_question import MeetingQuestion
from backend.models.processing_log import ProcessingLog, LogLevel
from backend.config import settings
from backend.services.ai import AIInterface
from backend.services.ai.mock import MockAI

# Set up logging
logger = logging.getLogger(__name__)


def _build_default_ai_client() -> AIInterface:
    """
    Return the AI client configured by the AI_PROVIDER setting.

    AI_PROVIDER=mock  (default) — MockAI: no model weights or API keys needed.
                                  Used for local development and CI.
    AI_PROVIDER=real            — RealAI: Whisper + diarization + OCR + Groq.
                                  Requires GROQ_API_KEY and Whisper weights.

    Import of RealAI is deferred so the heavy AI deps (torch, faster-whisper,
    sentence-transformers, etc.) are never imported when AI_PROVIDER=mock.
    """
    provider = (settings.AI_PROVIDER or "mock").lower().strip()

    if provider == "real":
        try:
            from backend.services.ai.real_adapter import RealAI
            logger.info(
                "AI_PROVIDER=real — using RealAI (Whisper + diarization + OCR + Groq)"
            )
            return RealAI()
        except Exception as exc:
            # Surface the import error clearly rather than silently falling back,
            # so a misconfigured environment fails loudly instead of running mock
            # in production without the operator noticing.
            raise RuntimeError(
                f"AI_PROVIDER=real but RealAI could not be initialised: {exc}. "
                "Check that all AI dependencies are installed and GROQ_API_KEY is set."
            ) from exc

    if provider != "mock":
        logger.warning(
            "Unknown AI_PROVIDER value '%s' — falling back to MockAI. "
            "Valid values: 'mock', 'real'.",
            provider,
        )

    logger.info("AI_PROVIDER=mock — using MockAI (no real AI calls)")
    return MockAI()


# ============================================================================
# Custom Exceptions
# ============================================================================

class ProcessingException(Exception):
    """Base exception for processing-related errors."""
    pass


class MeetingNotFoundException(ProcessingException):
    """Raised when the meeting is not found."""
    pass


class MeetingAlreadyProcessingException(ProcessingException):
    """Raised when the meeting is already being processed."""
    pass


class MeetingAlreadyCompletedException(ProcessingException):
    """Raised when the meeting is already SUMMARY_READY."""
    pass


class InvalidMeetingStateException(ProcessingException):
    """Raised when the meeting is in an invalid state for processing."""
    pass


class FileNotUsedException(ProcessingException):
    """Raised when the uploaded file doesn't exist or is invalid."""
    pass


# ============================================================================
# Status/Progress Mapping
# ============================================================================

PROCESSING_STATUS_MAP = {
    MeetingStatus.UPLOADED: (MeetingStatus.QUEUED, 10),
    MeetingStatus.QUEUED: (MeetingStatus.PROCESSING, 35),
    MeetingStatus.PROCESSING: (MeetingStatus.TRANSCRIBED, 60),
    MeetingStatus.TRANSCRIBED: (MeetingStatus.EMBEDDING_COMPLETE, 80),
    MeetingStatus.EMBEDDING_COMPLETE: (MeetingStatus.SUMMARY_READY, 100),
}


# ============================================================================
# Processing Service
# ============================================================================

class ProcessingService:
    """
    Orchestrates the complete meeting processing lifecycle.
    
    This service coordinates:
    - Loading and validating meetings
    - Managing status and progress through the lifecycle
    - Calling AI services through their interface
    - Persisting all AI outputs
    - Handling failures gracefully
    
    The service depends only on the AIInterface, not on any specific AI
    implementation. This allows swapping mock for real implementations
    without changing orchestration logic.
    """

    def __init__(self, db: Optional[Session] = None, ai_client: Optional[AIInterface] = None):
        """
        Initialize the processing service.
        
        Args:
            db: Optional database session. If not provided, a new session
                will be created via get_db().
            ai_client: Optional AI client implementation. If not provided,
                the client is selected based on the AI_PROVIDER setting:
                  AI_PROVIDER=mock (default) → MockAI (no model weights needed)
                  AI_PROVIDER=real           → RealAI (Whisper + OCR + Groq)
        """
        self._db = db
        self._db_session_created = False
        self._ai_client = ai_client if ai_client is not None else _build_default_ai_client()

    @property
    def db(self) -> Session:
        """Get or create database session."""
        if self._db is None:
            self._db = next(get_db_sync())
            self._db_session_created = True
        return self._db

    @property
    def ai_client(self) -> AIInterface:
        """Get AI client instance."""
        return self._ai_client

    def close(self) -> None:
        """Close the database session if one was created by this service."""
        if self._db is not None and self._db_session_created:
            self._db.close()
            self._db = None
            self._db_session_created = False

    def __enter__(self):
        """Context manager entry."""
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        """Context manager exit - ensures cleanup."""
        self.close()
        return False

    # --------------------------------------------------------------------------
    # Core Processing Method
    # --------------------------------------------------------------------------

    def process(self, meeting_id: int) -> Meeting:
        """
        Process a meeting through the complete AI pipeline.
        
        This is the main entry point for processing. It:
        1. Loads and validates the meeting
        2. Updates status through the lifecycle
        3. Calls AI services
        4. Persists all results
        5. Handles failures gracefully
        
        Args:
            meeting_id: ID of the meeting to process
            
        Returns:
            Meeting: The processed meeting (at SUMMARY_READY or FAILED status)
            
        Raises:
            MeetingNotFoundException: If meeting doesn't exist
            ProcessingException: For other validation or processing failures
        """
        # Wrap everything in try/except/finally to ensure no meeting gets
        # stuck in PROCESSING state after an error
        meeting = None
        try:
            meeting = self._load_and_validate(meeting_id)
            
            # Update to QUEUED
            self._set_status(meeting, MeetingStatus.QUEUED, progress=10)
            self._log_event(meeting.id, "processing_queued", "Meeting queued for processing")
            
            # Update to PROCESSING
            self._set_status(meeting, MeetingStatus.PROCESSING, progress=35)
            self._log_event(meeting.id, "processing_started", "AI processing started")
            
            # Execute AI pipeline
            self._run_ai_pipeline(meeting)
            
            # Update to SUMMARY_READY
            self._set_status(meeting, MeetingStatus.SUMMARY_READY, progress=100)
            self._log_event(meeting.id, "processing_completed", "Processing completed successfully")
            
            # Commit the final state
            self.db.commit()
            self.db.refresh(meeting)
            
            logger.info(f"Meeting {meeting_id} processed successfully")
            return meeting
            
        except MeetingNotFoundException:
            # Re-raise - meeting doesn't exist
            raise
        except FileNotUsedException:
            # Re-raise - meeting has no uploaded file
            raise
        except MeetingAlreadyProcessingException:
            # Re-raise - meeting is already being processed
            raise
        except MeetingAlreadyCompletedException:
            # Re-raise - meeting is already completed
            raise
        except InvalidMeetingStateException:
            # Re-raise - meeting is in invalid state
            raise
        except Exception as exc:
            # Any other exception - mark as FAILED
            logger.error(f"Processing failed for meeting {meeting_id}: {exc}", exc_info=True)
            self._set_failed_status(meeting_id, str(exc))
            self.db.commit()
            if meeting is not None:
                self.db.refresh(meeting)
            raise ProcessingException(f"Processing failed: {exc}") from exc
        finally:
            self.close()

    # --------------------------------------------------------------------------
    # Loading & Validation
    # --------------------------------------------------------------------------

    def _load_and_validate(self, meeting_id: int) -> Meeting:
        """
        Load a meeting from the database and validate it can be processed.
        
        Validation rules:
        - Meeting must exist
        - Meeting must have an uploaded file (file_key must be present)
        - Meeting must not already be PROCESSING
        - Meeting must not already be SUMMARY_READY (completed)
        - Meeting must not be in FAILED state
        
        Args:
            meeting_id: ID of the meeting to load
            
        Returns:
            Meeting: The loaded meeting object
            
        Raises:
            MeetingNotFoundException: If meeting doesn't exist
            FileNotUsedException: If meeting has no uploaded file
            MeetingAlreadyProcessingException: If meeting is already being processed
            MeetingAlreadyCompletedException: If meeting is already SUMMARY_READY
            InvalidMeetingStateException: If meeting is in any other invalid state
        """
        meeting = self.db.query(Meeting).filter(Meeting.id == meeting_id).first()
        
        if meeting is None:
            raise MeetingNotFoundException(f"Meeting {meeting_id} not found")
        
        # Check for uploaded file
        if not meeting.file_key:
            raise FileNotUsedException(
                f"Meeting {meeting_id} has no uploaded file"
            )
        
        # Validate current state
        if meeting.status == MeetingStatus.PROCESSING.value:
            raise MeetingAlreadyProcessingException(
                f"Meeting {meeting_id} is already being processed"
            )
        
        if meeting.status in (
            MeetingStatus.SUMMARY_READY.value,
            MeetingStatus.EMBEDDING_COMPLETE.value,
            MeetingStatus.COMPLETED.value,
        ):
            logger.info(
                f"Meeting {meeting_id} was {meeting.status} — resetting for reprocessing"
            )
            meeting.status = MeetingStatus.UPLOADED.value
            meeting.error_message = None
            meeting.progress = 0
            self.db.add(meeting)
            self.db.flush()
        
        # FAILED meetings are allowed to be reprocessed — reset state so
        # the pipeline can start clean from the beginning.
        if meeting.status == MeetingStatus.FAILED.value:
            logger.info(
                f"Meeting {meeting_id} was in FAILED state — resetting for reprocessing"
            )
            meeting.status = MeetingStatus.UPLOADED.value
            meeting.error_message = None
            meeting.progress = 0
            self.db.add(meeting)
            self.db.flush()
        
        # Ownership check is performed at the route layer before calling this service.
        # The service is only invoked internally (via Celery task or route handlers)
        # after the calling user has been authenticated and the meeting ownership
        # verified. For internal calls (e.g., Celery tasks), the meeting_id comes
        # from a validated route request.
        # 
        # If you need to call this service directly, ensure you first verify:
        #   if meeting.uploaded_by != current_user.id:
        #       raise ForbiddenException("Not authorized to process this meeting")
        
        return meeting

    # --------------------------------------------------------------------------
    # Status & Progress Management
    # --------------------------------------------------------------------------

    def _set_status(
        self,
        meeting: Meeting,
        new_status: MeetingStatus,
        progress: Optional[int] = None,
    ) -> None:
        """
        Centralized status and progress update.
        
        This is the ONLY method that should update meeting status/progress.
        All other code must go through this method to ensure consistency.
        
        The progress value is determined by PROCESSING_STATUS_MAP for most
        transitions, but can be overridden by passing a specific progress value.
        
        Args:
            meeting: The meeting to update
            new_status: The new lifecycle status
            progress: Optional progress override (0-100). If None, uses
                      the mapped progress for the status.
        """
        if progress is None:
            # Get mapped progress for this status transition
            _, mapped_progress = PROCESSING_STATUS_MAP.get(
                MeetingStatus(meeting.status), (None, 0)
            )
            progress = mapped_progress if mapped_progress is not None else 0
        
        meeting.status = new_status.value
        meeting.progress = progress
        
        # Update timestamps
        if new_status == MeetingStatus.PROCESSING:
            meeting.processing_started_at = meeting.updated_at
        
        if new_status in (MeetingStatus.SUMMARY_READY, MeetingStatus.FAILED):
            meeting.processing_completed_at = meeting.updated_at
        
        self.db.add(meeting)
        self.db.flush()  # Ensure the update is persisted
        
        logger.debug(
            f"Meeting {meeting.id}: status={new_status.value}, progress={progress}%"
        )

    def _set_failed_status(self, meeting_id: int, error_message: str) -> None:
        """
        Set a meeting to FAILED status.
        
        This is called when an exception occurs during processing.
        It preserves the current progress (doesn't overwrite).
        
        Args:
            meeting_id: ID of the meeting to mark as failed
            error_message: The error message to store
        """
        meeting = self.db.query(Meeting).filter(Meeting.id == meeting_id).first()
        if meeting:
            meeting.status = MeetingStatus.FAILED.value
            meeting.error_message = error_message
            meeting.processing_completed_at = meeting.updated_at
            self.db.add(meeting)
            self.db.flush()
            
            logger.info(
                f"Meeting {meeting_id} marked as FAILED: {error_message}"
            )

    # --------------------------------------------------------------------------
    # AI Pipeline Execution
    # --------------------------------------------------------------------------

    def _run_ai_pipeline(self, meeting: Meeting) -> None:
        """
        Execute the full AI pipeline for a meeting.
        
        This method calls each AI service and persists the results.
        It's designed to fail fast - if any stage fails, processing stops.
        
        Pipeline stages:
        1. Transcribe audio/video
        2. Extract OCR (for documents or video frames)
        3. Generate summary
        4. Extract insights (action items, decisions, questions)
        
        Args:
            meeting: The meeting to process
            
        Raises:
            Exception: Any exception from AI services is re-raised
        """
        file_path = meeting.file_key  # This is the object key in storage
        file_type = meeting.mime_type or "video/mp4"
        
        # Stage 1: Transcribe
        logger.info(f"Transcribing meeting {meeting.id}")
        transcription = self.ai_client.transcribe_audio(file_path, file_type)
        self._persist_transcript(meeting, transcription)
        self._set_status(meeting, MeetingStatus.TRANSCRIBED, progress=60)
        self.db.commit()
        self._log_event(meeting.id, "transcript_stored", "Transcript stored successfully")
        
        # Stage 2: OCR (always run, even if empty - documents may have no text)
        logger.info(f"Extracting OCR for meeting {meeting.id}")
        ocr_result = self.ai_client.extract_ocr(file_path, file_type)
        self._persist_ocr(meeting, ocr_result)
        self.db.commit()
        self._log_event(meeting.id, "ocr_stored", "OCR results stored successfully")
        
        # Stage 3: Generate Summary
        logger.info(f"Generating summary for meeting {meeting.id}")
        # Build text from transcript segments for summarization
        transcript_text = " ".join(
            seg.text for seg in transcription.segments
        )
        summary = self.ai_client.generate_summary(transcript_text)
        self._persist_summary(meeting, summary)
        self.db.commit()
        self._log_event(meeting.id, "summary_stored", "Summary stored successfully")
        
        # Stage 4: Extract Insights
        logger.info(f"Extracting insights for meeting {meeting.id}")
        insights = self.ai_client.extract_insights(transcript_text)
        self._persist_action_items(meeting, insights.action_items)
        self._persist_key_decisions(meeting, insights.key_decisions)
        self._persist_questions(meeting, insights.questions)
        self.db.commit()
        self._log_event(meeting.id, "insights_stored", "AI insights stored successfully")

    # --------------------------------------------------------------------------
    # Result Persistence Methods
    # --------------------------------------------------------------------------

    def _persist_transcript(
        self,
        meeting: Meeting,
        transcription: "TranscriptionResult",
    ) -> None:
        """
        Persist transcription results to the database.
        
        Args:
            meeting: The meeting to attach transcripts to
            transcription: The transcription result from AI service
        """
        # Clear any existing transcripts for this meeting (idempotent reprocessing)
        existing = self.db.query(Transcript).filter(Transcript.meeting_id == meeting.id).all()
        if existing:
            logger.info(
                f"Clearing {len(existing)} existing transcript segments for meeting {meeting.id}"
            )
            for t in existing:
                self.db.delete(t)
            self.db.flush()

        # Save raw transcripts & transcripts directly to the meeting row as well
        raw_text = " ".join(segment.text for segment in transcription.segments)
        meeting.raw_transcript = raw_text
        meeting.transcript = raw_text
        
        from backend.services.ai.utils import safe_json_dumps
        paragraphs = []
        for segment in transcription.segments:
            paragraphs.append({
                "speaker": segment.speaker,
                "paragraph": segment.text,
                "start_seconds": segment.start_time,
                "end_seconds": segment.end_time
            })
        meeting.speaker_transcript = safe_json_dumps(paragraphs)
        self.db.add(meeting)

        for segment in transcription.segments:
            transcript = Transcript(
                meeting_id=meeting.id,
                speaker=segment.speaker,
                text=segment.text,
                start_time=segment.start_time,
                end_time=segment.end_time,
            )
            self.db.add(transcript)
        
        logger.debug(
            f"Persisted {len(transcription.segments)} transcript segments "
            f"for meeting {meeting.id}"
        )

    def _persist_ocr(
        self,
        meeting: Meeting,
        ocr_result: "OCRResult",
    ) -> None:
        """
        Persist OCR results to the database.
        
        Args:
            meeting: The meeting to attach OCR results to
            ocr_result: The OCR result from AI service
        """
        for region in ocr_result.regions:
            ocr = OCRResult(
                meeting_id=meeting.id,
                frame_timestamp=region.frame_timestamp,
                text=region.text,
                confidence=region.confidence,
            )
            self.db.add(ocr)
        
        logger.debug(
            f"Persisted {len(ocr_result.regions)} OCR regions "
            f"for meeting {meeting.id}"
        )

    def _persist_summary(
        self,
        meeting: Meeting,
        summary_result: "SummaryResult",
    ) -> None:
        """
        Persist summary result to the database.
        
        Args:
            meeting: The meeting to attach summary to
            summary_result: The summary result from AI service
        """
        summary = Summary(
            meeting_id=meeting.id,
            summary=summary_result.summary,
            model_used=summary_result.model_used,
        )
        self.db.add(summary)
        
        logger.debug(
            f"Persisted summary for meeting {meeting.id}"
        )

    def _persist_action_items(
        self,
        meeting: Meeting,
        action_items: list,
    ) -> None:
        """
        Persist action items to the database.
        
        Args:
            meeting: The meeting to attach action items to
            action_items: List of ActionItem objects from AI service
        """
        for item in action_items:
            deadline = item.deadline

            if isinstance(deadline, str):
                deadline = datetime.strptime(deadline, "%Y-%m-%d")

            action_item = ActionItem(
                meeting_id=meeting.id,
                task=item.task,
                assignee=item.assignee,
                deadline=deadline,
                status="open",
            )
            self.db.add(action_item)
        
        logger.debug(
            f"Persisted {len(action_items)} action items "
            f"for meeting {meeting.id}"
        )

    def _persist_key_decisions(
        self,
        meeting: Meeting,
        key_decisions: list,
    ) -> None:
        """
        Persist key decisions to the database.
        
        Args:
            meeting: The meeting to attach decisions to
            key_decisions: List of KeyDecision objects from AI service
        """
        for decision in key_decisions:
            kd = KeyDecision(
                meeting_id=meeting.id,
                decision=decision.decision,
                speaker=decision.speaker,
                timestamp=decision.timestamp,
            )
            self.db.add(kd)
        
        logger.debug(
            f"Persisted {len(key_decisions)} key decisions "
            f"for meeting {meeting.id}"
        )

    def _persist_questions(
        self,
        meeting: Meeting,
        questions: list,
    ) -> None:
        """
        Persist Q&A pairs to the database.
        
        Args:
            meeting: The meeting to attach questions to
            questions: List of MeetingQuestionAnswer objects from AI service
        """
        for qa in questions:
            mq = MeetingQuestion(
                meeting_id=meeting.id,
                question=qa.question,
                answer=qa.answer,
            )
            self.db.add(mq)
        
        logger.debug(
            f"Persisted {len(questions)} questions "
            f"for meeting {meeting.id}"
        )

    # --------------------------------------------------------------------------
    # Logging
    # --------------------------------------------------------------------------

    def _log_event(
        self,
        meeting_id: int,
        event: str,
        detail: str,
        level: str = "info",
    ) -> None:
        """
        Record a processing event to the logs table.
        
        Args:
            meeting_id: ID of the meeting
            event: Event name (e.g., "transcript_stored")
            detail: Detailed description of the event
            level: Log level ("info", "warning", "error")
        """
        log_level = LogLevel(level.lower())
        log_entry = ProcessingLog(
            meeting_id=meeting_id,
            stage="processing",
            message=detail,
            log_level=log_level.value,
        )
        self.db.add(log_entry)
