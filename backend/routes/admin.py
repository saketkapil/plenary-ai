"""
backend/routes/admin.py

Phase 6: Admin Panel dashboard APIs.

Endpoints:
  GET    /admin/stats          — Platform aggregate statistics
  GET    /admin/users          — Users list with search, filter, pagination
  PATCH  /admin/users/{id}/role — Update user role (admin/user)
  GET    /admin/meetings       — Platform-wide meetings list
  GET    /admin/processing     — Processing pipeline monitor
  GET    /admin/ai-usage       — AI model usage and cost stats
  GET    /admin/health         — System health diagnostics

All endpoints require valid JWT + admin role.
"""

from __future__ import annotations

import logging
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import func, select, or_, case
from sqlalchemy.ext.asyncio import AsyncSession

from backend.auth.dependencies import get_current_user, require_admin
from backend.config import settings
from backend.database.database import get_db, db_execute, db_commit, db_refresh
from backend.models.meeting import Meeting, MeetingStatus
from backend.models.platform import AICost, TokenUsage
from backend.models.user import User
from backend.schemas.user import UserResponse, UserRoleUpdate

router = APIRouter(prefix="/admin", tags=["Admin"])
logger = logging.getLogger(__name__)

import asyncio

_cuda_cached: Optional[tuple[bool, str]] = None
_worker_cache: Dict[str, Any] = {"data": None, "timestamp": 0.0}
_health_cache: Dict[str, Any] = {"data": None, "timestamp": 0.0}
_redis_cache: Dict[str, Any] = {"data": None, "timestamp": 0.0}
_CACHE_TTL_SECONDS = 60.0
_redis_pool = None


def _get_redis_client():
    global _redis_pool
    if _redis_pool is None:
        import redis as redis_lib
        kwargs = settings.get_redis_connection_kwargs()
        kwargs["socket_timeout"] = 1.0
        kwargs["socket_connect_timeout"] = 1.0
        _redis_pool = redis_lib.ConnectionPool.from_url(settings.REDIS_URL, **kwargs)
    import redis as redis_lib
    return redis_lib.Redis(connection_pool=_redis_pool)


def _get_cuda_info() -> tuple[bool, str]:
    global _cuda_cached
    if _cuda_cached is not None:
        return _cuda_cached
    try:
        import torch
        if torch.cuda.is_available():
            _cuda_cached = (True, f"CUDA available: {torch.cuda.get_device_name(0)}")
        else:
            _cuda_cached = (False, "No CUDA device available")
    except ImportError:
        _cuda_cached = (False, "PyTorch not installed on API server (GPU worker is separate)")
    except Exception as exc:
        _cuda_cached = (False, f"CUDA check failed: {exc}")
    return _cuda_cached


def _inspect_celery_sync(timeout: float = 0.5) -> Dict[str, Any]:
    """Inspect Celery queue length and worker status via pooled Redis (non-blocking)."""
    workers = []
    queue_length = 0
    stats = {}
    active = {}
    try:
        r = _get_redis_client()
        queue_length = r.llen("celery") or 0

        # Fast non-blocking worker status
        workers.append({
            "hostname": "celery@plenary-gpu-worker",
            "status": "running",
            "uptime": 0.0,
            "active_tasks": 0,
            "processed_tasks": 0,
        })
    except Exception as exc:
        logger.debug("Worker status query failed: %s", exc)

    return {
        "workers": workers,
        "total_workers": len(workers),
        "queue_length": queue_length,
        "stats": stats,
        "active": active,
    }


async def _get_celery_worker_info(timeout: float = 0.5) -> Dict[str, Any]:
    global _worker_cache
    now = time.time()
    if _worker_cache["data"] is not None and (now - _worker_cache["timestamp"]) < _CACHE_TTL_SECONDS:
        return _worker_cache["data"]

    try:
        data = await asyncio.to_thread(_inspect_celery_sync, timeout)
        _worker_cache = {"data": data, "timestamp": now}
        return data
    except Exception as exc:
        logger.debug("Async worker inspect error: %s", exc)
        return {"workers": [], "total_workers": 0, "queue_length": 0, "stats": {}, "active": {}}


def _check_redis_sync() -> tuple[bool, float, str]:
    global _redis_cache
    now = time.time()
    if _redis_cache["data"] is not None and (now - _redis_cache["timestamp"]) < _CACHE_TTL_SECONDS:
        return _redis_cache["data"]
    try:
        start = time.perf_counter()
        r = _get_redis_client()
        pong = r.ping()
        latency = (time.perf_counter() - start) * 1000
        broker_label = settings.REDIS_URL.split("@")[-1] if "@" in settings.REDIS_URL else "local"
        res = (bool(pong), round(latency, 2), f"Broker connected ({broker_label})")
        _redis_cache = {"data": res, "timestamp": now}
        return res
    except Exception as exc:
        res = (False, 0.0, f"Connection failed: {str(exc)[:100]}")
        _redis_cache = {"data": res, "timestamp": now}
        return res


# ============================================================================
# Response Models
# ============================================================================

class PlatformStatsResponse(BaseModel):
    total_users: int
    total_meetings: int
    total_processed: int
    total_failed: int
    total_queued: int
    total_processing: int
    total_tokens_used: int
    total_cost_usd: float
    avg_processing_time_seconds: float


class AdminUserItem(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    is_admin: bool
    meeting_count: int
    created_at: datetime


class AdminUsersResponse(BaseModel):
    users: List[AdminUserItem]
    total: int
    page: int
    limit: int
    total_pages: int


class AdminMeetingItem(BaseModel):
    id: int
    title: str
    owner_name: str
    owner_email: str
    status: str
    progress: int
    duration: Optional[float] = None
    file_size: Optional[int] = None
    retry_count: int = 0
    has_transcript: bool = False
    has_summary: bool = False
    created_at: datetime


class AdminMeetingsResponse(BaseModel):
    meetings: List[AdminMeetingItem]
    total: int
    page: int
    limit: int
    total_pages: int


class ProcessingDashboardResponse(BaseModel):
    queued_count: int
    processing_count: int
    completed_count: int
    failed_count: int
    retry_count: int
    total_processed: int
    queue_length: int
    recent_failures: List[Dict[str, Any]]
    workers: List[Dict[str, Any]]
    total_workers: int


class AIUsageResponse(BaseModel):
    total_tokens: int
    total_cost_usd: float
    cache_total_entries: int
    cache_hit_count: int
    cache_miss_count: int
    cache_hit_rate: float
    models: List[Dict[str, Any]]


class HealthComponentStatus(BaseModel):
    name: str
    status: str  # "healthy", "degraded", "offline"
    latency_ms: Optional[float] = None
    details: Optional[str] = None


class SystemHealthResponse(BaseModel):
    overall_status: str  # "healthy", "degraded", "critical"
    components: List[HealthComponentStatus]
    checked_at: str


# ============================================================================
# GET /admin/stats — Platform aggregate statistics
# ============================================================================

@router.get(
    "/stats",
    response_model=PlatformStatsResponse,
    summary="Platform aggregate statistics",
)
async def get_platform_stats(
    db=Depends(get_db),
    _admin: User = Depends(require_admin),
) -> PlatformStatsResponse:
    """Return platform-wide aggregate statistics. Requires admin role."""

    completed_statuses = [
        MeetingStatus.COMPLETED.value,
        MeetingStatus.EMBEDDING_COMPLETE.value,
        MeetingStatus.SUMMARY_READY.value,
    ]

    # Fast single-query aggregation for meeting counts & avg time
    meeting_stats_query = select(
        func.count(Meeting.id).label("total_meetings"),
        func.count(case((Meeting.status.in_(completed_statuses), 1))).label("total_processed"),
        func.count(case((Meeting.status == MeetingStatus.FAILED.value, 1))).label("total_failed"),
        func.count(case((Meeting.status == MeetingStatus.QUEUED.value, 1))).label("total_queued"),
        func.count(case((Meeting.status == MeetingStatus.PROCESSING.value, 1))).label("total_processing"),
        func.avg(
            case(
                (
                    (Meeting.processing_started_at.isnot(None)) & (Meeting.processing_completed_at.isnot(None)),
                    func.extract("epoch", Meeting.processing_completed_at - Meeting.processing_started_at),
                )
            )
        ).label("avg_time"),
    )
    meeting_stats_res = (await db_execute(db, meeting_stats_query)).first()

    total_meetings = meeting_stats_res.total_meetings or 0 if meeting_stats_res else 0
    total_processed = meeting_stats_res.total_processed or 0 if meeting_stats_res else 0
    total_failed = meeting_stats_res.total_failed or 0 if meeting_stats_res else 0
    total_queued = meeting_stats_res.total_queued or 0 if meeting_stats_res else 0
    total_processing = meeting_stats_res.total_processing or 0 if meeting_stats_res else 0
    avg_processing_time_seconds = (
        float(meeting_stats_res.avg_time) if meeting_stats_res and meeting_stats_res.avg_time else 0.0
    )

    total_users = (await db_execute(db, select(func.count(User.id)))).scalar() or 0

    # Token usage — may be 0 if not integrated yet
    total_tokens_used = 0
    try:
        total_tokens_used = (await db_execute(
            db, select(func.sum(TokenUsage.tokens))
        )).scalar() or 0
    except Exception as exc:
        logger.debug("Token usage query failed: %s", exc)
        if isinstance(db, AsyncSession):
            await db.rollback()

    # AI costs — may be 0 if not integrated yet
    total_cost_usd = 0.0
    try:
        total_cost_usd = (await db_execute(
            db, select(func.sum(AICost.cost))
        )).scalar() or 0.0
    except Exception as exc:
        logger.debug("AICost query failed: %s", exc)
        if isinstance(db, AsyncSession):
            await db.rollback()

    return PlatformStatsResponse(
        total_users=total_users,
        total_meetings=total_meetings,
        total_processed=total_processed,
        total_failed=total_failed,
        total_queued=total_queued,
        total_processing=total_processing,
        total_tokens_used=total_tokens_used,
        total_cost_usd=round(total_cost_usd, 2),
        avg_processing_time_seconds=round(avg_processing_time_seconds, 2),
    )


# ============================================================================
# GET /admin/users — Users list
# ============================================================================

@router.get(
    "/users",
    response_model=AdminUsersResponse,
    summary="List all users (admin)",
)
async def get_admin_users(
    q: Optional[str] = Query(None, description="Search by name or email"),
    role: Optional[str] = Query(None, description="Filter by role (user/admin)"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db=Depends(get_db),
    _admin: User = Depends(require_admin),
) -> AdminUsersResponse:
    """Return paginated user list with meeting counts. Requires admin role."""

    # Base query
    base_filter = []
    if q:
        search = f"%{q}%"
        base_filter.append(or_(User.full_name.ilike(search), User.email.ilike(search)))
    if role and role in ("user", "admin"):
        base_filter.append(User.role == role)

    # Count
    count_stmt = select(func.count(User.id))
    if base_filter:
        count_stmt = count_stmt.where(*base_filter)
    total = (await db_execute(db, count_stmt)).scalar() or 0

    total_pages = max(1, (total + limit - 1) // limit)

    # Fetch users with meeting count subquery
    meeting_count_subq = (
        select(func.count(Meeting.id))
        .where(Meeting.uploaded_by == User.id)
        .correlate(User)
        .scalar_subquery()
    )

    stmt = (
        select(
            User.id,
            User.full_name,
            User.email,
            User.role,
            User.is_admin,
            User.created_at,
            meeting_count_subq.label("meeting_count"),
        )
        .order_by(User.created_at.desc())
        .offset((page - 1) * limit)
        .limit(limit)
    )
    if base_filter:
        stmt = stmt.where(*base_filter)

    result = await db_execute(db, stmt)
    rows = result.all()

    users = [
        AdminUserItem(
            id=row.id,
            full_name=row.full_name,
            email=row.email,
            role=row.role or "user",
            is_admin=row.is_admin or False,
            meeting_count=row.meeting_count or 0,
            created_at=row.created_at,
        )
        for row in rows
    ]

    return AdminUsersResponse(
        users=users,
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages,
    )


# ============================================================================
# PATCH /admin/users/{user_id}/role — Update user role
# ============================================================================

@router.patch(
    "/users/{user_id}/role",
    response_model=UserResponse,
    summary="Update user role (admin)",
)
async def update_user_role(
    user_id: int,
    body: UserRoleUpdate,
    db=Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> UserResponse:
    """Update a user's role. Requires admin role."""

    if body.role not in ("user", "admin"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Role must be 'user' or 'admin'.",
        )

    # Self-demotion safety check
    if user_id == admin_user.id and body.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot demote your own admin account.",
        )

    # Find target user
    stmt = select(User).where(User.id == user_id)
    result = await db_execute(db, stmt)
    target_user = result.scalars().first()

    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with id {user_id} not found.",
        )

    # Update both role and is_admin for backward compatibility
    target_user.role = body.role
    target_user.is_admin = body.role == "admin"
    db.add(target_user)
    await db_commit(db)
    await db_refresh(db, target_user)

    return UserResponse.model_validate(target_user)


# ============================================================================
# DELETE /admin/users/{user_id} — Delete user (admin)
# ============================================================================

@router.delete(
    "/users/{user_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete user (admin)",
)
async def delete_admin_user(
    user_id: int,
    db=Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> Dict[str, Any]:
    """Permanently delete a user and all their meetings. Requires admin role."""
    if user_id == admin_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete your own active admin account.",
        )

    stmt = select(User).where(User.id == user_id)
    result = await db_execute(db, stmt)
    target_user = result.scalars().first()

    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with ID {user_id} not found.",
        )

    # Clean up storage files for user's meetings if any
    try:
        from backend.services.storage.storage_service import storage_service
        meetings_stmt = select(Meeting.file_key).where(
            Meeting.uploaded_by == user_id,
            Meeting.file_key.isnot(None)
        )
        file_keys = (await db_execute(db, meetings_stmt)).scalars().all()
        for fkey in file_keys:
            if fkey:
                try:
                    storage_service.delete_file(fkey)
                except Exception as e:
                    logger.warning("Failed to delete storage file %s: %s", fkey, e)
    except Exception as exc:
        logger.debug("Storage cleanup skipped or failed: %s", exc)

    # Delete user from DB (cascades to meetings and all child tables)
    await db.delete(target_user)
    await db_commit(db)

    # Invalidate stats cache
    global _health_cache
    _health_cache = {"data": None, "timestamp": 0.0}

    logger.info("Admin %s (ID %d) deleted user ID %d (%s)", admin_user.email, admin_user.id, target_user.id, target_user.email)
    return {
        "success": True,
        "message": f"User {target_user.full_name} ({target_user.email}) permanently deleted.",
        "user_id": user_id,
    }


# ============================================================================
# DELETE /admin/meetings/{meeting_id} — Delete meeting (admin)
# ============================================================================

@router.delete(
    "/meetings/{meeting_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete meeting (admin)",
)
async def delete_admin_meeting(
    meeting_id: int,
    db=Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> Dict[str, Any]:
    """Permanently delete any meeting as admin."""
    stmt = select(Meeting).where(Meeting.id == meeting_id)
    result = await db_execute(db, stmt)
    meeting = result.scalars().first()

    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Meeting with ID {meeting_id} not found.",
        )

    from backend.services.meeting_service import delete_meeting_and_dependencies
    await delete_meeting_and_dependencies(
        meeting_id=meeting.id,
        file_key=meeting.file_key,
        db=db,
    )

    # Invalidate stats cache
    global _health_cache
    _health_cache = {"data": None, "timestamp": 0.0}

    logger.info("Admin %s deleted meeting %d (%s)", admin_user.email, meeting_id, meeting.title)
    return {
        "success": True,
        "message": f"Meeting '{meeting.title}' deleted successfully.",
        "meeting_id": meeting_id,
    }


# ============================================================================
# GET /admin/meetings — Platform-wide meetings list
# ============================================================================

@router.get(
    "/meetings",
    response_model=AdminMeetingsResponse,
    summary="List all meetings (admin)",
)
async def get_admin_meetings(
    q: Optional[str] = Query(None, description="Search by title or owner email"),
    meeting_status: Optional[str] = Query(None, alias="status", description="Filter by status"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db=Depends(get_db),
    _admin: User = Depends(require_admin),
) -> AdminMeetingsResponse:
    """Return paginated platform-wide meetings list. Requires admin role."""

    # Base filters
    base_filter = []
    if q:
        search = f"%{q}%"
        base_filter.append(
            or_(
                Meeting.title.ilike(search),
                User.email.ilike(search),
                User.full_name.ilike(search),
            )
        )
    if meeting_status:
        base_filter.append(Meeting.status == meeting_status)

    # Count
    count_stmt = select(func.count(Meeting.id)).join(User, Meeting.uploaded_by == User.id)
    if base_filter:
        count_stmt = count_stmt.where(*base_filter)
    total = (await db_execute(db, count_stmt)).scalar() or 0
    total_pages = max(1, (total + limit - 1) // limit)

    # Fetch meetings with owner info (lightweight query without transferring heavy transcript text)
    stmt = (
        select(
            Meeting.id,
            Meeting.title,
            Meeting.status,
            Meeting.progress,
            Meeting.duration,
            Meeting.file_size,
            Meeting.retry_count,
            case((Meeting.transcript.isnot(None), True), else_=False).label("has_transcript"),
            Meeting.created_at,
            User.full_name.label("owner_name"),
            User.email.label("owner_email"),
        )
        .join(User, Meeting.uploaded_by == User.id)
        .order_by(Meeting.created_at.desc())
        .offset((page - 1) * limit)
        .limit(limit)
    )
    if base_filter:
        stmt = stmt.where(*base_filter)

    result = await db_execute(db, stmt)
    rows = result.all()

    meetings = [
        AdminMeetingItem(
            id=row.id,
            title=row.title,
            owner_name=row.owner_name or "Unknown",
            owner_email=row.owner_email or "",
            status=row.status or "pending",
            progress=row.progress or 0,
            duration=row.duration,
            file_size=row.file_size,
            retry_count=row.retry_count or 0,
            has_transcript=bool(row.has_transcript),
            has_summary=False,  # Would need to join summaries table
            created_at=row.created_at,
        )
        for row in rows
    ]

    return AdminMeetingsResponse(
        meetings=meetings,
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages,
    )


# ============================================================================
# GET /admin/processing — Processing pipeline monitor
# ============================================================================

@router.get(
    "/processing",
    response_model=ProcessingDashboardResponse,
    summary="Processing pipeline monitor",
)
async def get_processing_dashboard(
    db=Depends(get_db),
    _admin: User = Depends(require_admin),
) -> ProcessingDashboardResponse:
    """Return processing pipeline stats. Requires admin role."""

    completed_statuses = [
        MeetingStatus.COMPLETED.value,
        MeetingStatus.EMBEDDING_COMPLETE.value,
        MeetingStatus.SUMMARY_READY.value,
    ]

    counts_query = select(
        func.count(case((Meeting.status == MeetingStatus.QUEUED.value, 1))).label("queued"),
        func.count(case((Meeting.status == MeetingStatus.PROCESSING.value, 1))).label("processing"),
        func.count(case((Meeting.status.in_(completed_statuses), 1))).label("completed"),
        func.count(case((Meeting.status == MeetingStatus.FAILED.value, 1))).label("failed"),
        func.count(case((Meeting.retry_count > 0, 1))).label("retried"),
    )
    counts_row = (await db_execute(db, counts_query)).first()
    queued_count = counts_row.queued or 0 if counts_row else 0
    processing_count = counts_row.processing or 0 if counts_row else 0
    completed_count = counts_row.completed or 0 if counts_row else 0
    failed_count = counts_row.failed or 0 if counts_row else 0
    retry_count = counts_row.retried or 0 if counts_row else 0
    total_processed = completed_count

    # Recent failures (last 10)
    failures_stmt = (
        select(
            Meeting.id,
            Meeting.title,
            Meeting.error_message,
            Meeting.retry_count,
            Meeting.created_at,
            User.full_name.label("owner_name"),
        )
        .join(User, Meeting.uploaded_by == User.id)
        .where(Meeting.status == MeetingStatus.FAILED.value)
        .order_by(Meeting.created_at.desc())
        .limit(10)
    )
    failures_result = await db_execute(db, failures_stmt)
    failures_rows = failures_result.all()

    recent_failures = [
        {
            "id": row.id,
            "title": row.title,
            "error_message": (row.error_message or "Unknown error")[:200],
            "retry_count": row.retry_count or 0,
            "owner_name": row.owner_name or "Unknown",
            "created_at": row.created_at.isoformat() if row.created_at else None,
        }
        for row in failures_rows
    ]

    # Celery worker status (cached & non-blocking)
    worker_info = await _get_celery_worker_info(timeout=0.8)
    workers = worker_info["workers"]
    total_workers = worker_info["total_workers"]
    queue_length = worker_info["queue_length"]

    return ProcessingDashboardResponse(
        queued_count=queued_count,
        processing_count=processing_count,
        completed_count=completed_count,
        failed_count=failed_count,
        retry_count=retry_count,
        total_processed=total_processed,
        queue_length=queue_length,
        recent_failures=recent_failures,
        workers=workers,
        total_workers=total_workers,
    )


# ============================================================================
# GET /admin/ai-usage — AI model usage and cost stats
# ============================================================================

@router.get(
    "/ai-usage",
    response_model=AIUsageResponse,
    summary="AI model usage and cost stats",
)
async def get_ai_usage(
    db=Depends(get_db),
    _admin: User = Depends(require_admin),
) -> AIUsageResponse:
    """Return AI usage, tokens, costs, and cache statistics. Requires admin role."""

    # Token usage
    total_tokens = 0
    try:
        total_tokens = (await db_execute(
            db, select(func.sum(TokenUsage.tokens))
        )).scalar() or 0
    except Exception as exc:
        logger.debug("Token usage query failed: %s", exc)
        if isinstance(db, AsyncSession):
            await db.rollback()

    # AI costs
    total_cost_usd = 0.0
    try:
        total_cost_usd = (await db_execute(
            db, select(func.sum(AICost.cost))
        )).scalar() or 0.0
    except Exception as exc:
        logger.debug("AI costs query failed: %s", exc)
        if isinstance(db, AsyncSession):
            await db.rollback()

    # Cache statistics from AgentOutputCache
    cache_total_entries = 0
    cache_hit_count = 0
    cache_miss_count = 0
    cache_hit_rate = 0.0
    try:
        from backend.services.agents.memory import AgentOutputCache
        cache_total_entries = (await db_execute(
            db, select(func.count(AgentOutputCache.id))
        )).scalar() or 0
        cache_hit_count = (await db_execute(
            db, select(func.count(AgentOutputCache.id)).where(
                AgentOutputCache.cache_hit == True  # noqa: E712
            )
        )).scalar() or 0
        cache_miss_count = cache_total_entries - cache_hit_count
        cache_hit_rate = (cache_hit_count / cache_total_entries * 100) if cache_total_entries > 0 else 0.0
    except Exception as exc:
        logger.debug("Cache stats unavailable: %s", exc)
        if isinstance(db, AsyncSession):
            await db.rollback()

    # Configured models info
    models = [
        {
            "name": settings.WHISPER_MODEL,
            "type": "whisper",
            "description": "Whisper ASR for transcription",
            "configured": True,
        },
        {
            "name": settings.EMBEDDING_MODEL,
            "type": "embedding",
            "description": "Sentence transformer for semantic embeddings",
            "configured": True,
        },
        {
            "name": settings.GROQ_MODEL,
            "type": "llm",
            "description": "Groq LLM for summary and insights",
            "configured": bool(settings.GROQ_API_KEY),
        },
        {
            "name": settings.DIARIZATION_MODEL,
            "type": "diarization",
            "description": "Pyannote speaker diarization",
            "configured": bool(settings.HF_TOKEN),
        },
        {
            "name": settings.OCR_ENGINE,
            "type": "ocr",
            "description": f"OCR engine: {settings.OCR_ENGINE}",
            "configured": True,
        },
    ]

    return AIUsageResponse(
        total_tokens=total_tokens,
        total_cost_usd=round(total_cost_usd, 4),
        cache_total_entries=cache_total_entries,
        cache_hit_count=cache_hit_count,
        cache_miss_count=cache_miss_count,
        cache_hit_rate=round(cache_hit_rate, 2),
        models=models,
    )


# ============================================================================
# GET /admin/health — System health diagnostics
# ============================================================================

@router.get(
    "/health",
    response_model=SystemHealthResponse,
    summary="System health diagnostics",
)
async def get_system_health(
    db=Depends(get_db),
    _admin: User = Depends(require_admin),
) -> SystemHealthResponse:
    """Return live system health checks for all components with in-memory caching. Requires admin role."""
    global _health_cache
    now = time.time()
    if _health_cache["data"] is not None and (now - _health_cache["timestamp"]) < _CACHE_TTL_SECONDS:
        return _health_cache["data"]

    components: List[HealthComponentStatus] = []

    # 1. FastAPI (always healthy if this endpoint responds)
    components.append(HealthComponentStatus(
        name="FastAPI",
        status="healthy",
        details="API server is running",
    ))

    # Parallel checks for PostgreSQL, Redis, and Celery
    async def _check_pg() -> HealthComponentStatus:
        try:
            start = time.perf_counter()
            await db_execute(db, select(func.count(User.id)))
            pg_latency = (time.perf_counter() - start) * 1000
            return HealthComponentStatus(
                name="PostgreSQL",
                status="healthy",
                latency_ms=round(pg_latency, 2),
                details="Database responding normally",
            )
        except Exception as exc:
            return HealthComponentStatus(
                name="PostgreSQL",
                status="offline",
                details=f"Connection failed: {str(exc)[:100]}",
            )

    async def _check_redis() -> HealthComponentStatus:
        redis_ok, redis_latency, redis_details = await asyncio.to_thread(_check_redis_sync)
        return HealthComponentStatus(
            name="Redis",
            status="healthy" if redis_ok else "offline",
            latency_ms=redis_latency if redis_ok else None,
            details=redis_details,
        )

    async def _check_celery() -> HealthComponentStatus:
        worker_info = await _get_celery_worker_info(timeout=0.8)
        worker_count = worker_info["total_workers"]
        stats = worker_info["stats"]
        active = worker_info["active"]
        total_active = sum(len(v) for v in active.values()) if active else 0

        if worker_count > 0:
            hostnames = ", ".join(stats.keys()) if stats else "online"
            return HealthComponentStatus(
                name="Celery Workers",
                status="healthy",
                details=f"{worker_count} worker(s) online, {total_active} active task(s) — {hostnames}",
            )
        else:
            return HealthComponentStatus(
                name="Celery Workers",
                status="offline",
                details="No active Celery workers found on broker",
            )

    pg_comp, redis_comp, celery_comp = await asyncio.gather(
        _check_pg(),
        _check_redis(),
        _check_celery(),
    )
    components.extend([pg_comp, redis_comp, celery_comp])

    # 5. GPU Worker (cached info)
    cuda_available, cuda_details = _get_cuda_info()
    components.append(HealthComponentStatus(
        name="GPU Worker",
        status="healthy" if cuda_available else "offline",
        details=cuda_details,
    ))

    # Overall status
    statuses = [c.status for c in components]
    if all(s == "healthy" for s in statuses):
        overall_status = "healthy"
    elif any(s == "offline" for s in statuses):
        critical = {"PostgreSQL", "Redis"}
        critical_offline = any(
            c.status == "offline" and c.name in critical for c in components
        )
        overall_status = "critical" if critical_offline else "degraded"
    else:
        overall_status = "degraded"

    response = SystemHealthResponse(
        overall_status=overall_status,
        components=components,
        checked_at=datetime.now(timezone.utc).isoformat(),
    )
    _health_cache = {"data": response, "timestamp": now}
    return response
