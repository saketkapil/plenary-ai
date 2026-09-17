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
All route handlers are async to avoid blocking the Uvicorn event loop.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.auth.dependencies import get_current_user
from backend.database.database import get_db, db_execute, db_commit, db_refresh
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
from backend.middleware.rate_limit import limiter
from backend.config import settings
from backend.tasks import process_meeting, ping  # Celery tasks
from backend.services.notification_service import notification_service

from backend.schemas.action_item import ActionItemUpdate, ActionItemResponse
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

router = APIRouter(prefix="/meetings", tags=["Processing"])
logger = logging.getLogger(__name__)


def _get_masked_broker_url() -> str:
    url = settings.CELERY_BROKER_URL or settings.REDIS_URL or ""
    if "@" in url:
        proto = url.split("://")[0]
        host = url.split("@")[-1]
        return f"{proto}://***:***@{host}"
    return url



# ---------------------------------------------------------------------------
# Shared helpers
# ---------------------------------------------------------------------------

_PROCESSABLE_STATUSES = {
    MeetingStatus.UPLOADED.value,
    MeetingStatus.FAILED.value,
    MeetingStatus.PENDING.value,
}

_MAX_MANUAL_RETRIES = 5


async def _get_owned_meeting_or_404(
    meeting_id: int, db: AsyncSession, current_user: User
) -> Meeting:
    """Return meeting if found and owned by current_user, else raise 404/403."""
    result = await db_execute(db, select(Meeting).where(Meeting.id == meeting_id))
    meeting = result.scalars().first()
    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Meeting {meeting_id} not found",
        )
    is_admin = getattr(current_user, "role", "user") == "admin" or getattr(current_user, "is_admin", False)
    if meeting.uploaded_by != current_user.id and not is_admin:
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
    db: AsyncSession,
    meeting_id: int,
    stage: str,
    message: str,
    level: LogLevel = LogLevel.INFO,
) -> None:
    """Add a processing log entry (queued — caller must await db.commit)."""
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
)
async def enqueue_processing(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProcessEnqueueResponse:
    meeting = await _get_owned_meeting_or_404(meeting_id, db, current_user)
    _require_file(meeting)

    current_status = meeting.status
    if current_status == MeetingStatus.PROCESSING.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Meeting is already being processed. Poll /status for progress.",
        )
    if current_status == MeetingStatus.QUEUED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Meeting is already queued for processing.",
        )

    meeting.status = MeetingStatus.QUEUED.value
    meeting.progress = 0
    meeting.error_message = None
    _add_log(db, meeting_id, "api_enqueue", "Processing enqueued via POST /process")
    await db_commit(db)
    await db_refresh(db, meeting)

    broker_masked = _get_masked_broker_url()
    logger.info(
        "[CELERY_PUBLISH] Enqueuing task='%s' meeting_id=%d queue='celery' broker='%s'",
        process_meeting.name,
        meeting_id,
        broker_masked,
    )
    try:
        task = process_meeting.delay(meeting_id)
        logger.info(
            "[CELERY_PUBLISHED] SUCCESS: task_id=%s task_name='%s' meeting_id=%d queue='celery'",
            task.id,
            process_meeting.name,
            meeting_id,
        )
        notification_service.notify_meeting_queued(
            meeting_id=meeting.id,
            title=meeting.title,
            user_email=getattr(current_user, "email", None),
            file_name=getattr(meeting, "file_name", None),
        )
    except Exception as exc:
        logger.error(
            "[CELERY_PUBLISH_FAILED] ERROR: Could not enqueue task='%s' meeting_id=%d to broker='%s': %s",
            process_meeting.name,
            meeting_id,
            broker_masked,
            exc,
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Background processing broker unavailable: {exc}",
        )

    return ProcessEnqueueResponse(
        meeting_id=meeting_id,
        task_id=task.id,
        status=MeetingStatus(meeting.status),
        message="Meeting processing enqueued",
    )


@router.post(
    "/test-celery-ping",
    status_code=status.HTTP_200_OK,
    summary="Trigger safe Celery ping test task",
)
async def trigger_celery_ping() -> dict:
    """
    Publish backend.tasks.ping to Redis broker without running any GPU tasks or touching meetings.
    Used for verifying FastAPI -> Redis -> Local Celery Worker connectivity.
    """
    broker_masked = _get_masked_broker_url()
    logger.info(
        "[CELERY_PING_PUBLISH] Enqueuing task='%s' queue='celery' broker='%s'",
        ping.name,
        broker_masked,
    )
    try:
        task = ping.delay()
        logger.info(
            "[CELERY_PING_PUBLISHED] SUCCESS: task_id=%s task_name='%s' queue='celery'",
            task.id,
            ping.name,
        )
        return {
            "status": "enqueued",
            "task_id": task.id,
            "task_name": ping.name,
            "queue": "celery",
            "broker_host": broker_masked,
            "message": "Ping task published to Redis. Check your local Celery worker terminal for 'Task backend.tasks.ping[...] received'",
        }
    except Exception as exc:
        logger.error(
            "[CELERY_PING_FAILED] Error publishing to broker='%s': %s",
            broker_masked,
            exc,
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Failed to publish ping task to Redis: {exc}",
        )


@router.get(
    "/test-celery-ping/{task_id}",
    status_code=status.HTTP_200_OK,
    summary="Check result of Celery ping test task",
)
async def get_celery_ping_status(task_id: str) -> dict:
    """Check if the local worker executed the ping task and returned 'pong'."""
    from backend.celery_app import celery_app
    res = celery_app.AsyncResult(task_id)
    return {
        "task_id": task_id,
        "state": res.state,
        "ready": res.ready(),
        "result": res.result if res.ready() and not isinstance(res.result, Exception) else (str(res.result) if isinstance(res.result, Exception) else None),
    }


@router.get(
    "/worker-status",
    status_code=status.HTTP_200_OK,
    summary="Check GPU Celery worker heartbeat and queue status",
)
async def get_gpu_worker_status() -> dict:
    """Fast non-blocking check if the local GPU worker is active via Redis heartbeat."""
    is_active = False
    queue_len = 0
    try:
        from backend.tasks import _get_redis_client
        r = _get_redis_client()
        hb = r.get("plenary:gpu_worker:heartbeat")
        queue_len = r.llen("celery") or 0
        is_active = hb is not None
    except Exception as exc:
        logger.debug("GPU worker status check failed: %s", exc)

    return {
        "gpu_worker_active": is_active,
        "worker_name": "NVIDIA RTX 3050 (CUDA 12.9)",
        "queue_length": queue_len,
        "status": "active" if is_active else "offline",
        "message": (
            "Local GPU worker is active and accepting tasks."
            if is_active
            else "Local GPU worker is offline. Queued tasks will process once the worker is started."
        ),
    }


@router.get(
    "/{meeting_id}/status",
    response_model=MeetingStatusResponse,
    status_code=status.HTTP_200_OK,
    summary="Get processing status",
)
async def get_processing_status(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> MeetingStatusResponse:
    meeting = await _get_owned_meeting_or_404(meeting_id, db, current_user)

    gpu_worker_active = False
    try:
        from backend.tasks import _get_redis_client
        r = _get_redis_client()
        gpu_worker_active = r.get("plenary:gpu_worker:heartbeat") is not None
    except Exception:
        pass

    return MeetingStatusResponse(
        meeting_id=meeting.id,
        status=MeetingStatus(meeting.status),
        progress=meeting.progress,
        started_at=meeting.processing_started_at,
        completed_at=meeting.processing_completed_at,
        error_message=meeting.error_message,
        retry_count=meeting.retry_count or 0,
        last_retry_at=meeting.last_retry_at,
        gpu_worker_active=gpu_worker_active,
    )


@router.post(
    "/{meeting_id}/retry",
    response_model=RetryResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Retry a failed meeting",
)
async def retry_processing(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> RetryResponse:
    # Use SELECT FOR UPDATE to prevent duplicate enqueues from concurrent retries.
    result = await db_execute(db, 
        select(Meeting)
        .where(Meeting.id == meeting_id)
        .with_for_update()
    )
    meeting = result.scalars().first()
    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Meeting {meeting_id} not found",
        )
    is_admin = getattr(current_user, "role", "user") == "admin" or getattr(current_user, "is_admin", False)
    if meeting.uploaded_by != current_user.id and not is_admin:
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
    await db_commit(db)
    await db_refresh(db, meeting)

    broker_masked = _get_masked_broker_url()
    logger.info(
        "[CELERY_RETRY_PUBLISH] Enqueuing task='%s' meeting_id=%d retry=%d queue='celery' broker='%s'",
        process_meeting.name,
        meeting_id,
        new_retry_count,
        broker_masked,
    )
    try:
        task = process_meeting.delay(meeting_id)
        logger.info(
            "[CELERY_RETRY_PUBLISHED] SUCCESS: task_id=%s task_name='%s' meeting_id=%d retry=%d queue='celery'",
            task.id,
            process_meeting.name,
            meeting_id,
            new_retry_count,
        )
        notification_service.notify_meeting_queued(
            meeting_id=meeting.id,
            title=meeting.title,
            user_email=getattr(current_user, "email", None),
            file_name=getattr(meeting, "file_name", None),
        )
    except Exception as exc:
        logger.error(
            "[CELERY_RETRY_PUBLISH_FAILED] ERROR: Could not retry task='%s' meeting_id=%d: %s",
            process_meeting.name,
            meeting_id,
            exc,
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Background processing broker unavailable: {exc}",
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
)
async def get_processing_logs(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProcessingLogsResponse:
    await _get_owned_meeting_or_404(meeting_id, db, current_user)
    result = await db_execute(db, 
        select(ProcessingLog)
        .filter(ProcessingLog.meeting_id == meeting_id)
        .order_by(ProcessingLog.created_at.asc())
    )
    logs = result.scalars().all()
    return ProcessingLogsResponse(
        meeting_id=meeting_id,
        logs=logs,
        total=len(logs),
    )


# ---------------------------------------------------------------------------
# Module 3 — AI result read endpoints
# ---------------------------------------------------------------------------

@router.get(
    "/{meeting_id}/transcript",
    response_model=TranscriptListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get transcript segments",
)
async def get_transcript(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> TranscriptListResponse:
    await _get_owned_meeting_or_404(meeting_id, db, current_user)
    result = await db_execute(db, 
        select(Transcript)
        .filter(Transcript.meeting_id == meeting_id)
        .order_by(Transcript.start_time.asc().nullsfirst())
    )
    rows = result.scalars().all()
    return TranscriptListResponse(meeting_id=meeting_id, segments=rows, total=len(rows))


@router.get(
    "/{meeting_id}/ocr",
    response_model=OCRListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get OCR results",
)
async def get_ocr(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> OCRListResponse:
    await _get_owned_meeting_or_404(meeting_id, db, current_user)
    result = await db_execute(db, 
        select(OCRResult)
        .filter(OCRResult.meeting_id == meeting_id)
        .order_by(OCRResult.frame_timestamp.asc().nullsfirst())
    )
    rows = result.scalars().all()
    return OCRListResponse(meeting_id=meeting_id, regions=rows, total=len(rows))


@router.get(
    "/{meeting_id}/summary",
    response_model=SummaryListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get meeting summary",
)
async def get_summary(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SummaryListResponse:
    await _get_owned_meeting_or_404(meeting_id, db, current_user)
    result = await db_execute(db, 
        select(Summary)
        .filter(Summary.meeting_id == meeting_id)
        .order_by(Summary.generated_at.asc())
    )
    rows = result.scalars().all()
    return SummaryListResponse(meeting_id=meeting_id, summaries=rows, total=len(rows))


@router.get(
    "/{meeting_id}/action-items",
    response_model=ActionItemsListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get action items",
)
async def get_action_items(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ActionItemsListResponse:
    await _get_owned_meeting_or_404(meeting_id, db, current_user)
    result = await db_execute(db, 
        select(ActionItem)
        .filter(ActionItem.meeting_id == meeting_id)
        .order_by(ActionItem.created_at.asc())
    )
    rows = result.scalars().all()
    return ActionItemsListResponse(
        meeting_id=meeting_id, action_items=rows, total=len(rows)
    )


@router.patch(
    "/{meeting_id}/action-items/{action_item_id}",
    response_model=ActionItemResponse,
    status_code=status.HTTP_200_OK,
    summary="Update action item status or details",
)
async def update_action_item(
    meeting_id: int,
    action_item_id: int,
    payload: ActionItemUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ActionItemResponse:
    await _get_owned_meeting_or_404(meeting_id, db, current_user)
    result = await db_execute(
        db,
        select(ActionItem).filter(
            ActionItem.id == action_item_id,
            ActionItem.meeting_id == meeting_id,
        ),
    )
    action_item = result.scalars().first()
    if not action_item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Action item {action_item_id} not found",
        )
    if payload.status is not None:
        action_item.status = (
            payload.status.value
            if hasattr(payload.status, "value")
            else str(payload.status)
        )
    if payload.assignee is not None:
        action_item.assignee = payload.assignee
    if payload.task is not None:
        action_item.task = payload.task
    if payload.deadline is not None:
        action_item.deadline = payload.deadline
    await db_commit(db)
    await db_refresh(db, action_item)
    return ActionItemResponse.model_validate(action_item)


@router.get(
    "/{meeting_id}/key-decisions",
    response_model=KeyDecisionsListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get key decisions",
)
@router.get(
    "/{meeting_id}/decisions",
    response_model=KeyDecisionsListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get key decisions",
)
async def get_key_decisions(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> KeyDecisionsListResponse:
    await _get_owned_meeting_or_404(meeting_id, db, current_user)
    result = await db_execute(db, 
        select(KeyDecision)
        .filter(KeyDecision.meeting_id == meeting_id)
        .order_by(KeyDecision.created_at.asc())
    )
    rows = result.scalars().all()
    return KeyDecisionsListResponse(
        meeting_id=meeting_id, key_decisions=rows, total=len(rows)
    )


@router.get(
    "/{meeting_id}/questions",
    response_model=QuestionsListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Q&A pairs",
)
async def get_questions(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> QuestionsListResponse:
    await _get_owned_meeting_or_404(meeting_id, db, current_user)
    result = await db_execute(db, 
        select(MeetingQuestion)
        .filter(MeetingQuestion.meeting_id == meeting_id)
        .order_by(MeetingQuestion.created_at.asc())
    )
    rows = result.scalars().all()
    return QuestionsListResponse(
        meeting_id=meeting_id, questions=rows, total=len(rows)
    )


@router.get(
    "/{meeting_id}/chunks",
    response_model=ChunksListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get semantic chunks",
)
async def get_chunks(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ChunksListResponse:
    await _get_owned_meeting_or_404(meeting_id, db, current_user)
    result = await db_execute(db, 
        select(MeetingChunk)
        .filter(MeetingChunk.meeting_id == meeting_id)
        .order_by(MeetingChunk.chunk_index.asc())
    )
    rows = result.scalars().all()
    return ChunksListResponse(meeting_id=meeting_id, chunks=rows, total=len(rows))
