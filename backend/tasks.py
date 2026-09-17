"""
backend/tasks.py

Celery tasks for background meeting processing.

Design rules
------------
- This module ONLY wraps the MeetingProcessingPipeline — it does NOT
  reimplement any AI logic.
- All AI work is delegated to MeetingProcessingPipeline.process_meeting(meeting_id).
- Status events are published to Redis pub/sub so the WebSocket endpoint
  (backend/routes/websocket.py) can forward them to connected clients.
- autoretry_for references RETRYABLE_EXCEPTIONS from the exception hierarchy
  (Module 6) — it does NOT catch bare Exception.

Redis pub/sub channel naming
-----------------------------
    meeting_progress:{meeting_id}

Message format (JSON)
---------------------
    {
        "event":    "PROCESSING",          # MeetingStatus value or lifecycle label
        "progress": 35,                    # 0-100
        "meeting_id": 42,
        "error":    null                   # set only on FAILED
    }

Retries
-------
autoretry_for=(RETRYABLE_EXCEPTIONS,) with exponential backoff.
max_retries is read from settings so it is tunable via CELERY_MAX_RETRIES.
After all retries are exhausted Celery marks the task as FAILURE and
on_failure() marks the meeting FAILED in the DB.
"""

from __future__ import annotations

import json
import logging
import os
import traceback
from datetime import datetime, timezone
from typing import Optional

from celery import Task
from celery.utils.log import get_task_logger

from backend.celery_app import celery_app
from backend.config import settings
from backend.core.exceptions import RETRYABLE_EXCEPTIONS, ProcessingException
from backend.database.database import SessionLocal as _SessionLocal
import backend.database.database as _db_module
from backend.models.meeting import Meeting, MeetingStatus
from backend.models.processing_log import ProcessingLog, LogLevel

from backend.services.notification_service import notification_service

logger = get_task_logger(__name__)

# ---------------------------------------------------------------------------
# Redis pub/sub helpers
# ---------------------------------------------------------------------------


def _get_redis_client():
    """
    Return a redis.Redis client using the configured REDIS_URL.

    Import is deferred so the module can be imported in environments where
    redis-py is not installed (e.g. during unit tests with task_always_eager).
    """
    import redis  # type: ignore
    import ssl

    if settings.REDIS_URL.startswith("rediss://"):
        return redis.from_url(
            settings.REDIS_URL,
            decode_responses=True,
            ssl_cert_reqs=ssl.CERT_NONE,
        )
    return redis.from_url(settings.REDIS_URL, decode_responses=True)


def _publish_event(
    meeting_id: int,
    event: str,
    progress: int,
    error: Optional[str] = None,
) -> None:
    """
    Publish a progress event to the meeting's Redis pub/sub channel.

    Failures are logged but never re-raised — a pub/sub hiccup must not
    fail the whole processing task.
    """
    channel = f"meeting_progress:{meeting_id}"
    payload = json.dumps(
        {
            "event": event,
            "progress": progress,
            "meeting_id": meeting_id,
            "error": error,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
    )
    try:
        client = _get_redis_client()
        client.publish(channel, payload)
        client.set("plenary:gpu_worker:heartbeat", str(datetime.now(timezone.utc).timestamp()), ex=60)
        client.set("plenary:gpu_worker:active", "1", ex=60)
        logger.debug("Published %s to %s", event, channel)
    except Exception as exc:  # noqa: BLE001
        logger.warning(
            "Redis publish failed for meeting %d event %s: %s",
            meeting_id,
            event,
            exc,
        )


# ---------------------------------------------------------------------------
# DB helpers (independent of the HTTP request lifecycle)
# ---------------------------------------------------------------------------


def _mark_meeting_failed(meeting_id: int, error_message: str) -> None:
    """
    Open a fresh DB session and mark the meeting FAILED.

    Called from on_failure() — at that point the task's own session may
    already be closed or in an inconsistent state.
    """
    db = _db_module.SessionLocal()
    try:
        meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
        if meeting:
            meeting.status = MeetingStatus.FAILED.value
            meeting.error_message = error_message
            meeting.processing_completed_at = datetime.now(timezone.utc)
            db.add(meeting)
            db.add(
                ProcessingLog(
                    meeting_id=meeting_id,
                    stage="task_failure",
                    message=f"Task permanently failed: {error_message[:500]}",
                    log_level=LogLevel.ERROR.value,
                )
            )
            db.commit()
            logger.info("Marked meeting %d as FAILED", meeting_id)
    except Exception as exc:  # noqa: BLE001
        logger.error("Could not mark meeting %d as FAILED in DB: %s", meeting_id, exc)
    finally:
        db.close()


def _add_processing_log(
    meeting_id: int,
    stage: str,
    message: str,
    level: LogLevel = LogLevel.INFO,
) -> None:
    """Write a ProcessingLog entry in its own short-lived session."""
    db = _db_module.SessionLocal()
    try:
        db.add(
            ProcessingLog(
                meeting_id=meeting_id,
                stage=stage,
                message=message,
                log_level=level.value,
            )
        )
        db.commit()
    except Exception as exc:  # noqa: BLE001
        logger.warning(
            "Could not write processing log for meeting %d: %s", meeting_id, exc
        )
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Celery task
# ---------------------------------------------------------------------------


def _get_meeting_title(meeting_id: int) -> Optional[str]:
    """Retrieve meeting title safely for notifications without throwing."""
    db = _db_module.SessionLocal()
    try:
        meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
        return meeting.title if meeting else None
    except Exception:
        return None
    finally:
        db.close()


class ProcessMeetingTask(Task):
    """
    Custom base Task class.

    on_failure() is called by Celery after all retries are exhausted.
    We use it to make one final DB write marking the meeting FAILED and
    publish a FAILED event so WebSocket clients are notified.
    """

    def on_failure(self, exc, task_id, args, kwargs, einfo):  # noqa: ANN001
        meeting_id: Optional[int] = args[0] if args else kwargs.get("meeting_id")
        if meeting_id is not None:
            error_str = str(exc) or traceback.format_exc()
            _mark_meeting_failed(meeting_id, error_str)
            _publish_event(
                meeting_id=meeting_id,
                event=MeetingStatus.FAILED.value,
                progress=0,
                error=error_str[:500],
            )
            title = _get_meeting_title(meeting_id)
            notification_service.notify_processing_failed(
                meeting_id=meeting_id,
                title=title,
                error=error_str,
            )
        super().on_failure(exc, task_id, args, kwargs, einfo)

    def on_retry(self, exc, task_id, args, kwargs, einfo):  # noqa: ANN001
        meeting_id: Optional[int] = args[0] if args else kwargs.get("meeting_id")
        if meeting_id is not None:
            attempt = self.request.retries + 1
            logger.warning(
                "Retrying meeting %d processing (attempt %d/%d): %s",
                meeting_id,
                attempt,
                settings.CELERY_MAX_RETRIES,
                exc,
            )
            _add_processing_log(
                meeting_id=meeting_id,
                stage="retry",
                message=f"Retry attempt {attempt}/{settings.CELERY_MAX_RETRIES}: {exc}",
                level=LogLevel.WARNING,
            )
        super().on_retry(exc, task_id, args, kwargs, einfo)


@celery_app.task(
    base=ProcessMeetingTask,
    bind=True,
    name="backend.tasks.process_meeting",
    # Retry on any exception in the Phase 2 hierarchy (not bare Exception).
    autoretry_for=RETRYABLE_EXCEPTIONS,
    max_retries=settings.CELERY_MAX_RETRIES,
    retry_backoff=settings.CELERY_RETRY_BACKOFF,
    retry_backoff_max=600,  # cap backoff at 10 minutes between retries
    retry_jitter=True,
    # Time limits — inherited from celery_app.conf but explicit here for clarity.
    soft_time_limit=settings.CELERY_TASK_SOFT_TIME_LIMIT,
    time_limit=settings.CELERY_TASK_TIME_LIMIT,
    # Acknowledge only after the task finishes (late ack).
    acks_late=True,
)
def process_meeting(self: ProcessMeetingTask, meeting_id: int) -> dict:
    """
    Background Celery task: run the full AI processing pipeline for a meeting.

    Steps
    -----
    1. Publish QUEUED event.
    2. Delegate all work to MeetingProcessingPipeline.process_meeting(meeting_id).
       The pipeline runs transcription, diarization, OCR, chunking, and embeddings,
       and ends at EMBEDDING_COMPLETE. We do NOT duplicate that logic here.
    3. Publish a final SUCCESS or FAILED event based on the outcome.

    Returns a simple dict summary so the result can be inspected via
    AsyncResult if needed.

    Raises
    ------
    Any exception that is an instance of RETRYABLE_EXCEPTIONS will be caught
    by Celery's autoretry mechanism and re-queued up to max_retries times.
    Other exceptions propagate to on_failure().
    """
    logger.info("process_meeting started — meeting_id=%d", meeting_id)

    # Fetch meeting title safely for notifications
    meeting_title = _get_meeting_title(meeting_id)

    # ── 1. Publish initial QUEUED event ──────────────────────────────────
    _publish_event(
        meeting_id=meeting_id,
        event=MeetingStatus.QUEUED.value,
        progress=0,
    )
    _add_processing_log(
        meeting_id=meeting_id,
        stage="task_started",
        message=f"Celery task started (attempt {self.request.retries + 1}/{settings.CELERY_MAX_RETRIES + 1})",
    )

    # Prevent duplicate start notifications during Celery retry backoffs
    if getattr(self.request, "retries", 0) == 0:
        _provider_hint = os.environ.get("AI_PROVIDER", getattr(settings, "AI_PROVIDER", "real")).lower().strip()
        notification_service.notify_processing_started(
            meeting_id=meeting_id,
            title=meeting_title,
            device=settings.AI_DEVICE,
            provider=_provider_hint,
        )

    # ── 2. Delegate to the appropriate pipeline ──────────────────────
    # AI_PROVIDER=real  → MeetingProcessingPipeline (full pipeline with
    #                     chunking + embeddings, ends at EMBEDDING_COMPLETE)
    # AI_PROVIDER=mock  → ProcessingService (mock AI, no file download,
    #                     ends at SUMMARY_READY — used by tests)
    try:
        _publish_event(
            meeting_id=meeting_id,
            event=MeetingStatus.PROCESSING.value,
            progress=10,
        )

        _provider = os.environ.get("AI_PROVIDER", getattr(settings, "AI_PROVIDER", "mock")).lower().strip()
        # If DATABASE_URL points to SQLite (test environment), always use
        # ProcessingService regardless of AI_PROVIDER.
        # MeetingProcessingPipeline requires a real downloadable file which
        # tests don't provide — ProcessingService uses MockAI and skips download.
        _db_url = os.environ.get("DATABASE_URL", "")
        if (_db_url.startswith("sqlite") and "memory" in _db_url) or _provider == "mock":
            _provider = "mock"

        if _provider == "real":
            from backend.services.ai.pipeline import MeetingProcessingPipeline
            pipeline = MeetingProcessingPipeline()
            result = pipeline.process_meeting(meeting_id)
            final_status = MeetingStatus.EMBEDDING_COMPLETE.value if result else MeetingStatus.FAILED.value
            final_progress = 100 if result else 0
        else:
            # mock path — used in tests (task_always_eager=True)
            # Pass MockAI() explicitly so ProcessingService never reads the
            # frozen settings.AI_PROVIDER (which may be "real" from .env).
            from backend.services.ai.mock import MockAI
            from backend.services.processing_service import ProcessingService
            with ProcessingService(ai_client=MockAI()) as service:
                meeting = service.process(meeting_id)
            final_status = meeting.status if meeting else MeetingStatus.SUMMARY_READY.value
            final_progress = meeting.progress if meeting else 100

        _publish_event(
            meeting_id=meeting_id,
            event=final_status,
            progress=final_progress,
        )
        _add_processing_log(
            meeting_id=meeting_id,
            stage="task_completed",
            message=f"Processing completed successfully — status={final_status}",
        )

        if final_status != MeetingStatus.FAILED.value:
            notification_service.notify_processing_completed(
                meeting_id=meeting_id,
                title=meeting_title,
                status=final_status,
            )
        else:
            notification_service.notify_processing_failed(
                meeting_id=meeting_id,
                title=meeting_title,
                error="Pipeline returned FAILED status",
            )

        logger.info(
            "process_meeting completed — meeting_id=%d status=%s progress=%d",
            meeting_id,
            final_status,
            final_progress,
        )
        return {
            "meeting_id": meeting_id,
            "status": final_status,
            "progress": final_progress,
        }

    except RETRYABLE_EXCEPTIONS as exc:
        # Let Celery autoretry handle this — just log and re-raise.
        logger.warning(
            "Retryable error in meeting %d processing: %s",
            meeting_id,
            exc,
        )
        _publish_event(
            meeting_id=meeting_id,
            event="RETRYING",
            progress=0,
            error=str(exc),
        )
        raise  # Celery autoretry_for will catch this

    except Exception as exc:
        # Non-retryable failure — log, publish, let on_failure() handle DB write.
        logger.error(
            "Non-retryable error in meeting %d processing: %s",
            meeting_id,
            exc,
            exc_info=True,
        )
        _publish_event(
            meeting_id=meeting_id,
            event=MeetingStatus.FAILED.value,
            progress=0,
            error=str(exc)[:500],
        )
        raise


@celery_app.task(name="backend.tasks.ping")
def ping() -> str:
    """Safe lightweight healthcheck task for verifying Celery worker connectivity."""
    logger.info("[PING_TASK] Celery worker received and executed ping successfully.")
    return "pong"

