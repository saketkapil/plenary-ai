"""
backend/routes/processing.py

Phase 2 REST endpoints for background processing control and AI result reads.

Module 2 — Processing control:
    POST /meetings/{id}/process        Enqueue processing (returns 202)
    GET  /meetings/{id}/status         Poll current status + progress
    POST /meetings/{id}/retry          Re-enqueue a FAILED meeting
    GET  /meetings/{id}/logs           All ProcessingLog entries for a meeting

Module 3 — AI result reads (all require meeting ownership; all return
           200 + empty list/object if meeting exists but has no rows yet):
    GET  /meetings/{id}/transcript
    GET  /meetings/{id}/ocr
    GET  /meetings/{id}/summary
    GET  /meetings/{id}/action-items
    GET  /meetings/{id}/key-decisions
    GET  /meetings/{id}/questions
    GET  /meetings/{id}/chunks

All routes require a valid JWT (via get_current_user dependency).

Design notes
------------
- Ownership is checked with the shared _get_owned_meeting_or_404 helper
  (same pattern as routes/meeting.py) — 404 if missing, 403 if not owned.
- Module 3 endpoints return 200 + empty collections for meetings that exist
  but have no rows yet — NOT 404 — so frontends can poll safely.
- The retry endpoint uses a SELECT … FOR UPDATE to prevent double-enqueue
  when /retry is called twice in rapid succession.
- Processing status transitions:
    UPLOADED / FAILED → POST /process → QUEUED → task runs → SUMMARY_READY
    FAILED only       → POST /retry   → QUEUED → task runs → SUMMARY_READY
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.auth.dependencies import get_current_user
from backend.database.database import get_db
from backend.models.meeting import Meeting, MeetingStatus
from backend.models.processing_log import ProcessingLog, LogLevel
from backend.models.transcript import Transcript
from backend.models.ocr_result import OCRResult
from backend.models.summary import Summary
from backend.models.action_item import ActionItem
from backend.models.key_decision import KeyDecision
from backend.models.meeting_question import MeetingQuestion
from backend.models.meeting_chunk import MeetingChunk
from backend.models.user import User
from backend.schemas.processing import (
    ActionItemsListResponse,
    ChunksListResponse,
    KeyDecisionsListResponse,
    MeetingStatusResponse,
    OCRListResponse,
    ProcessEnqueueResponse,
    ProcessingLogsResponse,
    QuestionsListResponse,
    RetryResponse,
    SummaryListResponse,
    TranscriptListResponse,
)
from backend.tasks import process_meeting  # noqa: E402 — after model imports

router = APIRouter(prefix="/meetings", tags=["Processing"])
logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Shared helpers
# ---------------------------------------------------------------------------

# Statuses from which fresh processing can be triggered.
_PROCESSABLE_STATUSES = {
    MeetingStatus.UPLOADED.value,
    MeetingStatus.FAILED.value,
    MeetingStatus.PENDING.value,
}

# Maximum manual retries (a ceiling enforced at the API layer, separate from
# Celery's internal autoretry limit).
_MAX_MANUAL_RETRIES = 5


def _get_owned_meeting_or_404(
    meeting_id: int, db: Session, current_user: User
) -> Meeting:
    """Return meeting if found and owned by current_user, else raise 404/403."""
    meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Meeting {meeting_id} not found",
        )
    if meeting.uploaded_by != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to access this meeting",
        )
    return meeting


def _require_file(meeting: Meeting) -> None:
    """Raise 400 if the meeting has no uploaded file."""
    if not meeting.file_key:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Meeting has no uploaded file. Upload a file before processing.",
        )


def _add_log(
    db: Session,
    meeting_id: int,
    stage: str,
    message: str,
    level: LogLevel = LogLevel.INFO,
) -> None:
    db.add(
        ProcessingLog(
            meeting_id=meeting_id,
            stage=stage,
            message=message,
            log_level=level.value,
        )
    )


# ---------------------------------------------------------------------------
# Module 2 — Processing control endpoints
# ---------------------------------------------------------------------------

@router.post(
    "/{meeting_id}/process",
    response_model=ProcessEnqueueResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Enqueue meeting processing",
    description=(
        "Validate that the meeting exists, is owned by the caller, and is in a "
        "startable state (UPLOADED or FAILED), then enqueue it as a Celery background "
        "task. Returns 202 immediately — processing happens asynchronously.\n\n"
        "Poll **GET /meetings/{id}/status** for progress updates or connect to "
        "**WS /ws/meetings/{id}** for real-time events."
    ),
    responses={
        202: {"description": "Processing enqueued successfully"},
        400: {"description": "Meeting has no uploaded file, or is already processing / completed"},
        401: {"description": "Missing or invalid JWT"},
        403: {"description": "Meeting owned by a different user"},
        404: {"description": "Meeting not found"},
    },
)
def enqueue_processing(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProcessEnqueueResponse:
    meeting = _get_owned_meeting_or_404(meeting_id, db, current_user)
    _require_file(meeting)

    current_status = meeting.status
    if current_status == MeetingStatus.PROCESSING.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Meeting is already being processed. Poll /status for progress.",
        )
    if current_status in (
        MeetingStatus.SUMMARY_READY.value,
        MeetingStatus.EMBEDDING_COMPLETE.value,
        MeetingStatus.COMPLETED.value,
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Meeting has already been processed (status={current_status}). "
                "Use POST /retry only if the meeting is in FAILED state."
            ),
        )
    if current_status == MeetingStatus.QUEUED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Meeting is already queued for processing.",
        )

    # Transition to QUEUED before enqueuing so the status is consistent
    # even if the worker picks it up before this HTTP response is sent.
    meeting.status = MeetingStatus.QUEUED.value
    meeting.progress = 0
    meeting.error_message = None
    _add_log(db, meeting_id, "api_enqueue", "Processing enqueued via POST /process")
    db.commit()
    db.refresh(meeting)

    task = process_meeting.delay(meeting_id)

    logger.info(
        "User %d enqueued meeting %d for processing (task_id=%s)",
        current_user.id, meeting_id, task.id,
    )
    return ProcessEnqueueResponse(
        meeting_id=meeting_id,
        task_id=task.id,
        status=MeetingStatus(meeting.status),
        message="Meeting processing enqueued",
    )


@router.get(
    "/{meeting_id}/status",
    response_model=MeetingStatusResponse,
    status_code=status.HTTP_200_OK,
    summary="Get processing status",
    description=(
        "Return the current processing lifecycle status and progress percentage "
        "for a meeting. Suitable for polling.\n\n"
        "For real-time updates use **WS /ws/meetings/{id}** instead."
    ),
    responses={
        200: {"description": "Current processing status"},
        401: {"description": "Missing or invalid JWT"},
        403: {"description": "Meeting owned by a different user"},
        404: {"description": "Meeting not found"},
    },
)
def get_processing_status(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> MeetingStatusResponse:
    meeting = _get_owned_meeting_or_404(meeting_id, db, current_user)
    return MeetingStatusResponse(
        meeting_id=meeting.id,
        status=MeetingStatus(meeting.status),
        progress=meeting.progress,
        started_at=meeting.processing_started_at,
        completed_at=meeting.processing_completed_at,
        error_message=meeting.error_message,
        retry_count=meeting.retry_count or 0,
        last_retry_at=meeting.last_retry_at,
    )


@router.post(
    "/{meeting_id}/retry",
    response_model=RetryResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Retry a failed meeting",
    description=(
        "Re-enqueue processing for a meeting that is in **FAILED** state. "
        "Increments `retry_count`, clears `error_message`, resets progress to 0, "
        "and enqueues a new Celery task.\n\n"
        "Only meetings with `status == FAILED` are retriable. Calling this on "
        "any other status returns **400**.\n\n"
        f"A hard ceiling of **{_MAX_MANUAL_RETRIES}** manual retries is enforced "
        "to prevent meetings from being re-queued indefinitely."
    ),
    responses={
        202: {"description": "Retry enqueued successfully"},
        400: {"description": "Meeting is not in FAILED state, or max retries exceeded"},
        401: {"description": "Missing or invalid JWT"},
        403: {"description": "Meeting owned by a different user"},
        404: {"description": "Meeting not found"},
    },
)
def retry_processing(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> RetryResponse:
    # Use SELECT FOR UPDATE to prevent duplicate enqueues from concurrent retries.
    meeting = (
        db.execute(
            select(Meeting)
            .where(Meeting.id == meeting_id)
            .with_for_update()
        )
        .scalars()
        .first()
    )
    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Meeting {meeting_id} not found",
        )
    if meeting.uploaded_by != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to access this meeting",
        )

    if meeting.status != MeetingStatus.FAILED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Only FAILED meetings can be retried. "
                f"Current status: {meeting.status}"
            ),
        )

    _require_file(meeting)

    current_retries = meeting.retry_count or 0
    if current_retries >= _MAX_MANUAL_RETRIES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Maximum manual retry limit ({_MAX_MANUAL_RETRIES}) reached. "
                "Investigate the underlying failure before forcing further retries."
            ),
        )

    # Reset processing fields and increment retry counter atomically.
    new_retry_count = current_retries + 1
    meeting.status = MeetingStatus.QUEUED.value
    meeting.progress = 0
    meeting.error_message = None
    meeting.retry_count = new_retry_count
    meeting.last_retry_at = datetime.now(timezone.utc)
    _add_log(
        db, meeting_id, "api_retry",
        f"Manual retry #{new_retry_count} enqueued via POST /retry",
    )
    db.commit()
    db.refresh(meeting)

    task = process_meeting.delay(meeting_id)

    logger.info(
        "User %d retried meeting %d (retry_count=%d task_id=%s)",
        current_user.id, meeting_id, new_retry_count, task.id,
    )
    return RetryResponse(
        meeting_id=meeting_id,
        task_id=task.id,
        status=MeetingStatus(meeting.status),
        retry_count=new_retry_count,
        message=f"Meeting retry #{new_retry_count} enqueued",
    )


@router.get(
    "/{meeting_id}/logs",
    response_model=ProcessingLogsResponse,
    status_code=status.HTTP_200_OK,
    summary="Get processing logs",
    description=(
        "Return all ProcessingLog entries for a meeting ordered by creation "
        "timestamp ascending. Each entry includes the processing stage, a "
        "human-readable message, and a log level (info / warning / error)."
    ),
    responses={
        200: {"description": "List of processing log entries (may be empty)"},
        401: {"description": "Missing or invalid JWT"},
        403: {"description": "Meeting owned by a different user"},
        404: {"description": "Meeting not found"},
    },
)
def get_processing_logs(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProcessingLogsResponse:
    meeting = _get_owned_meeting_or_404(meeting_id, db, current_user)
    logs = (
        db.query(ProcessingLog)
        .filter(ProcessingLog.meeting_id == meeting_id)
        .order_by(ProcessingLog.created_at.asc())
        .all()
    )
    return ProcessingLogsResponse(
        meeting_id=meeting_id,
        logs=logs,
        total=len(logs),
    )


# ---------------------------------------------------------------------------
# Module 3 — AI result read endpoints
# ---------------------------------------------------------------------------
# All endpoints follow the same pattern:
#   1. Verify ownership (404/403 on failure).
#   2. Query the relevant table.
#   3. Return 200 + empty list if no rows exist yet — NOT 404.

@router.get(
    "/{meeting_id}/transcript",
    response_model=TranscriptListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get transcript segments",
    description=(
        "Return all transcript segments for a meeting, ordered by start time. "
        "Returns **200 + empty list** if the meeting exists but has not been "
        "transcribed yet — not 404."
    ),
    responses={
        200: {"description": "Transcript segments (may be empty if not yet processed)"},
        401: {"description": "Missing or invalid JWT"},
        403: {"description": "Meeting owned by a different user"},
        404: {"description": "Meeting not found"},
    },
)
def get_transcript(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> TranscriptListResponse:
    _get_owned_meeting_or_404(meeting_id, db, current_user)
    rows = (
        db.query(Transcript)
        .filter(Transcript.meeting_id == meeting_id)
        .order_by(Transcript.start_time.asc().nullsfirst())
        .all()
    )
    return TranscriptListResponse(meeting_id=meeting_id, segments=rows, total=len(rows))


@router.get(
    "/{meeting_id}/ocr",
    response_model=OCRListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get OCR results",
    description=(
        "Return all OCR-extracted text regions for a meeting, ordered by frame "
        "timestamp. Returns **200 + empty list** if the meeting exists but OCR "
        "has not run yet."
    ),
    responses={
        200: {"description": "OCR text regions (may be empty if not yet processed)"},
        401: {"description": "Missing or invalid JWT"},
        403: {"description": "Meeting owned by a different user"},
        404: {"description": "Meeting not found"},
    },
)
def get_ocr(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> OCRListResponse:
    _get_owned_meeting_or_404(meeting_id, db, current_user)
    rows = (
        db.query(OCRResult)
        .filter(OCRResult.meeting_id == meeting_id)
        .order_by(OCRResult.frame_timestamp.asc().nullsfirst())
        .all()
    )
    return OCRListResponse(meeting_id=meeting_id, regions=rows, total=len(rows))


@router.get(
    "/{meeting_id}/summary",
    response_model=SummaryListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get meeting summary",
    description=(
        "Return all summary records for a meeting. Most meetings will have a "
        "single summary; some pipelines may generate multiple variants. "
        "Returns **200 + empty list** if the meeting exists but no summary has "
        "been generated yet."
    ),
    responses={
        200: {"description": "Summary records (may be empty if not yet processed)"},
        401: {"description": "Missing or invalid JWT"},
        403: {"description": "Meeting owned by a different user"},
        404: {"description": "Meeting not found"},
    },
)
def get_summary(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SummaryListResponse:
    _get_owned_meeting_or_404(meeting_id, db, current_user)
    rows = (
        db.query(Summary)
        .filter(Summary.meeting_id == meeting_id)
        .order_by(Summary.generated_at.asc())
        .all()
    )
    return SummaryListResponse(meeting_id=meeting_id, summaries=rows, total=len(rows))


@router.get(
    "/{meeting_id}/action-items",
    response_model=ActionItemsListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get action items",
    description=(
        "Return all action items extracted from the meeting. "
        "Returns **200 + empty list** if the meeting exists but no action items "
        "have been extracted yet."
    ),
    responses={
        200: {"description": "Action items (may be empty if not yet processed)"},
        401: {"description": "Missing or invalid JWT"},
        403: {"description": "Meeting owned by a different user"},
        404: {"description": "Meeting not found"},
    },
)
def get_action_items(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ActionItemsListResponse:
    _get_owned_meeting_or_404(meeting_id, db, current_user)
    rows = (
        db.query(ActionItem)
        .filter(ActionItem.meeting_id == meeting_id)
        .order_by(ActionItem.created_at.asc())
        .all()
    )
    return ActionItemsListResponse(
        meeting_id=meeting_id, action_items=rows, total=len(rows)
    )


@router.get(
    "/{meeting_id}/key-decisions",
    response_model=KeyDecisionsListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get key decisions",
    description=(
        "Return all key decisions extracted from the meeting. "
        "Returns **200 + empty list** if the meeting exists but no decisions "
        "have been extracted yet."
    ),
    responses={
        200: {"description": "Key decisions (may be empty if not yet processed)"},
        401: {"description": "Missing or invalid JWT"},
        403: {"description": "Meeting owned by a different user"},
        404: {"description": "Meeting not found"},
    },
)
def get_key_decisions(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> KeyDecisionsListResponse:
    _get_owned_meeting_or_404(meeting_id, db, current_user)
    rows = (
        db.query(KeyDecision)
        .filter(KeyDecision.meeting_id == meeting_id)
        .order_by(KeyDecision.created_at.asc())
        .all()
    )
    return KeyDecisionsListResponse(
        meeting_id=meeting_id, key_decisions=rows, total=len(rows)
    )


@router.get(
    "/{meeting_id}/questions",
    response_model=QuestionsListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Q&A pairs",
    description=(
        "Return all question-and-answer pairs generated from the meeting. "
        "Returns **200 + empty list** if the meeting exists but no Q&A pairs "
        "have been generated yet."
    ),
    responses={
        200: {"description": "Q&A pairs (may be empty if not yet processed)"},
        401: {"description": "Missing or invalid JWT"},
        403: {"description": "Meeting owned by a different user"},
        404: {"description": "Meeting not found"},
    },
)
def get_questions(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> QuestionsListResponse:
    _get_owned_meeting_or_404(meeting_id, db, current_user)
    rows = (
        db.query(MeetingQuestion)
        .filter(MeetingQuestion.meeting_id == meeting_id)
        .order_by(MeetingQuestion.created_at.asc())
        .all()
    )
    return QuestionsListResponse(
        meeting_id=meeting_id, questions=rows, total=len(rows)
    )


@router.get(
    "/{meeting_id}/chunks",
    response_model=ChunksListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get semantic chunks",
    description=(
        "Return all semantic text chunks produced by the chunking stage. "
        "Each chunk has an embedding status indicating whether a vector "
        "embedding has been generated. "
        "Returns **200 + empty list** if the meeting exists but chunking has "
        "not run yet."
    ),
    responses={
        200: {"description": "Semantic chunks (may be empty if not yet processed)"},
        401: {"description": "Missing or invalid JWT"},
        403: {"description": "Meeting owned by a different user"},
        404: {"description": "Meeting not found"},
    },
)
def get_chunks(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ChunksListResponse:
    _get_owned_meeting_or_404(meeting_id, db, current_user)
    rows = (
        db.query(MeetingChunk)
        .filter(MeetingChunk.meeting_id == meeting_id)
        .order_by(MeetingChunk.chunk_index.asc())
        .all()
    )
    return ChunksListResponse(meeting_id=meeting_id, chunks=rows, total=len(rows))
