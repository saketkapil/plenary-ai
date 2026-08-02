"""
backend/routes/admin.py

Phase 5 admin dashboard APIs.

Modules:
  3  — GET /admin/processing (queued/failed/retry counts)
  3  — GET /admin/cache (agent cache hit/miss stats)
  4  — GET /admin/workers (Celery worker status)
  10 — GET /admin/stats (platform aggregate stats)
  10 — GET /admin/models (configured models list, read-only)

All endpoints require is_admin=True on the current user.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.auth.dependencies import get_current_user
from backend.config import settings
from backend.database.database import get_db
from backend.models.meeting import Meeting, MeetingStatus
from backend.models.platform import AICost, TokenUsage
from backend.models.user import User
from backend.services.agents.memory import AgentOutputCache

router = APIRouter(prefix="/admin", tags=["Admin"])
logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Admin-only dependency
# ---------------------------------------------------------------------------

def require_admin(current_user: User = Depends(get_current_user)) -> User:
    """
    Dependency that requires the current user to have is_admin=True.
    Raises 403 otherwise.
    """
    if not current_user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin privileges required",
        )
    return current_user


# ---------------------------------------------------------------------------
# Module 3 — Processing dashboard
# ---------------------------------------------------------------------------

class ProcessingDashboardResponse(BaseModel):
    queued_count: int
    processing_count: int
    failed_count: int
    retry_count: int  # meetings with retry_count > 0
    total_processed: int


@router.get(
    "/processing",
    response_model=ProcessingDashboardResponse,
    summary="Processing dashboard stats",
)
def get_processing_dashboard(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> ProcessingDashboardResponse:
    """
    Return counts for queued, processing, failed, and retry-pending meetings.
    Requires admin role.
    """
    queued_count = (
        db.query(Meeting)
        .filter(Meeting.status == MeetingStatus.QUEUED.value)
        .count()
    )
    processing_count = (
        db.query(Meeting)
        .filter(Meeting.status == MeetingStatus.PROCESSING.value)
        .count()
    )
    failed_count = (
        db.query(Meeting)
        .filter(Meeting.status == MeetingStatus.FAILED.value)
        .count()
    )
    retry_count = (
        db.query(Meeting)
        .filter(Meeting.retry_count > 0)
        .count()
    )
    total_processed = (
        db.query(Meeting)
        .filter(
            Meeting.status.in_([
                MeetingStatus.COMPLETED.value,
                MeetingStatus.EMBEDDING_COMPLETE.value,
                MeetingStatus.SUMMARY_READY.value,
            ])
        )
        .count()
    )

    return ProcessingDashboardResponse(
        queued_count=queued_count,
        processing_count=processing_count,
        failed_count=failed_count,
        retry_count=retry_count,
        total_processed=total_processed,
    )


class CacheStatsResponse(BaseModel):
    total_entries: int
    unique_meetings: int
    unique_capabilities: int
    cache_hit_count: int  # BS1: count of rows with cache_hit=true
    cache_miss_count: int
    hit_rate: float  # 0-100


@router.get(
    "/cache",
    response_model=CacheStatsResponse,
    summary="Agent cache statistics",
)
def get_cache_stats(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> CacheStatsResponse:
    """
    Return agent_output_cache statistics.
    Requires admin role.
    """
    total_entries = db.query(AgentOutputCache).count()
    unique_meetings = (
        db.query(func.count(func.distinct(AgentOutputCache.meeting_id)))
        .scalar() or 0
    )
    unique_capabilities = (
        db.query(func.count(func.distinct(AgentOutputCache.capability)))
        .scalar() or 0
    )
    # BS1: cache_hit column
    cache_hit_count = (
        db.query(AgentOutputCache)
        .filter(AgentOutputCache.cache_hit == True)  # noqa: E712
        .count()
    )
    cache_miss_count = total_entries - cache_hit_count
    hit_rate = (cache_hit_count / total_entries * 100) if total_entries > 0 else 0.0

    return CacheStatsResponse(
        total_entries=total_entries,
        unique_meetings=unique_meetings,
        unique_capabilities=unique_capabilities,
        cache_hit_count=cache_hit_count,
        cache_miss_count=cache_miss_count,
        hit_rate=round(hit_rate, 2),
    )


# ---------------------------------------------------------------------------
# Module 4 — Worker monitoring
# ---------------------------------------------------------------------------

class WorkerInfo(BaseModel):
    hostname: str
    status: str
    uptime: float  # seconds
    active_tasks: int
    processed_tasks: int
    failed_tasks: int


class WorkerMonitoringResponse(BaseModel):
    workers: List[WorkerInfo]
    total_workers: int
    queue_length: int


@router.get(
    "/workers",
    response_model=WorkerMonitoringResponse,
    summary="Celery worker status",
)
def get_worker_status(
    _admin: User = Depends(require_admin),
) -> WorkerMonitoringResponse:
    """
    Return Celery worker stats via control.inspect().
    Requires admin role.
    """
    try:
        from backend.celery_app import celery_app
        import redis  # type: ignore

        # Inspect active workers
        inspect = celery_app.control.inspect()
        stats = inspect.stats() or {}
        active = inspect.active() or {}

        workers: List[WorkerInfo] = []
        for hostname, worker_stats in stats.items():
            active_count = len(active.get(hostname, []))
            workers.append(
                WorkerInfo(
                    hostname=hostname,
                    status="running",
                    uptime=worker_stats.get("uptime", 0.0),
                    active_tasks=active_count,
                    processed_tasks=worker_stats.get("total", {}).get("backend.tasks.process_meeting", 0),
                    failed_tasks=0,  # Celery doesn't expose this directly via inspect
                )
            )

        # Queue length from Redis
        redis_client = redis.from_url(settings.REDIS_URL, decode_responses=False)
        queue_length = redis_client.llen("celery")  # Default Celery queue

        return WorkerMonitoringResponse(
            workers=workers,
            total_workers=len(workers),
            queue_length=queue_length,
        )

    except Exception as exc:
        logger.warning("Worker monitoring failed: %s", exc)
        return WorkerMonitoringResponse(
            workers=[],
            total_workers=0,
            queue_length=0,
        )


# ---------------------------------------------------------------------------
# Module 10 — Platform stats
# ---------------------------------------------------------------------------

class PlatformStatsResponse(BaseModel):
    total_users: int
    total_meetings: int
    total_processed: int
    total_failed: int
    total_tokens_used: int  # sum from token_usage table (may be 0 if not integrated)
    total_cost_usd: float   # sum from ai_costs table (may be 0 if not integrated)
    avg_processing_time_seconds: float


@router.get(
    "/stats",
    response_model=PlatformStatsResponse,
    summary="Platform aggregate statistics",
)
def get_platform_stats(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> PlatformStatsResponse:
    """
    Return platform-wide aggregate statistics.
    Requires admin role.
    """
    total_users = db.query(User).count()
    total_meetings = db.query(Meeting).count()
    total_processed = (
        db.query(Meeting)
        .filter(
            Meeting.status.in_([
                MeetingStatus.COMPLETED.value,
                MeetingStatus.EMBEDDING_COMPLETE.value,
                MeetingStatus.SUMMARY_READY.value,
            ])
        )
        .count()
    )
    total_failed = (
        db.query(Meeting)
        .filter(Meeting.status == MeetingStatus.FAILED.value)
        .count()
    )

    # BS2: token_usage (may be empty until teammate's integration)
    total_tokens_used = db.query(func.sum(TokenUsage.tokens)).scalar() or 0

    # BS3: ai_costs (may be empty until teammate's integration)
    total_cost_usd = db.query(func.sum(AICost.cost)).scalar() or 0.0

    # Avg processing time from processing_completed_at - processing_started_at
    avg_time_query = (
        db.query(
            func.avg(
                func.extract(
                    "epoch",
                    Meeting.processing_completed_at - Meeting.processing_started_at,
                )
            )
        )
        .filter(
            Meeting.processing_started_at.isnot(None),
            Meeting.processing_completed_at.isnot(None),
        )
        .scalar()
    )
    avg_processing_time_seconds = float(avg_time_query) if avg_time_query else 0.0

    return PlatformStatsResponse(
        total_users=total_users,
        total_meetings=total_meetings,
        total_processed=total_processed,
        total_failed=total_failed,
        total_tokens_used=total_tokens_used,
        total_cost_usd=round(total_cost_usd, 2),
        avg_processing_time_seconds=round(avg_processing_time_seconds, 2),
    )


class ModelInfo(BaseModel):
    model_name: str
    model_type: str  # e.g., "whisper", "embedding", "llm"
    configured: bool
    description: str


class ModelsResponse(BaseModel):
    models: List[ModelInfo]


@router.get(
    "/models",
    response_model=ModelsResponse,
    summary="Configured AI models (read-only)",
)
def get_configured_models(
    _admin: User = Depends(require_admin),
) -> ModelsResponse:
    """
    Return a list of configured AI models from settings.
    Read-only — does not allow changing model configuration.
    Requires admin role.
    """
    models: List[ModelInfo] = [
        ModelInfo(
            model_name=settings.WHISPER_MODEL,
            model_type="whisper",
            configured=True,
            description="Whisper ASR model for transcription",
        ),
        ModelInfo(
            model_name=settings.EMBEDDING_MODEL,
            model_type="embedding",
            configured=True,
            description="Sentence transformer for semantic embeddings",
        ),
        ModelInfo(
            model_name=settings.GROQ_MODEL,
            model_type="llm",
            configured=bool(settings.GROQ_API_KEY),
            description="Groq LLM for summary and insights",
        ),
        ModelInfo(
            model_name=settings.DIARIZATION_MODEL,
            model_type="diarization",
            configured=bool(settings.HF_TOKEN),
            description="Pyannote speaker diarization model",
        ),
        ModelInfo(
            model_name=settings.OCR_ENGINE,
            model_type="ocr",
            configured=True,
            description=f"OCR engine: {settings.OCR_ENGINE}",
        ),
    ]

    return ModelsResponse(models=models)
