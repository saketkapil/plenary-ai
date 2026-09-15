"""
backend/routes/search.py

Phase 5 Module 6 — Search and filter APIs.

Endpoints:
  GET /search                  — Full-text search across meetings
  GET /meetings/search         — Meeting-scoped search (title, description, transcript)
  GET /meetings/filter         — Filter meetings by status, owner, date range

All endpoints require authentication via get_current_user.
Users can search/filter their own meetings.
"""

from __future__ import annotations

import logging
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select, func, or_
from sqlalchemy.ext.asyncio import AsyncSession

from backend.auth.dependencies import get_current_user
from backend.database.database import get_db, db_execute
from backend.models.meeting import Meeting
from backend.models.user import User

router = APIRouter(tags=["Search"])
logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Response schemas
# ---------------------------------------------------------------------------

class MeetingSearchResult(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: Optional[str] = None
    status: str
    progress: int
    created_at: datetime


class SearchResponse(BaseModel):
    results: List[MeetingSearchResult]
    total: int
    query: str


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get(
    "/search",
    response_model=SearchResponse,
    summary="Full-text search across meetings",
)
async def search_global(
    q: str = Query(..., min_length=1, description="Search query"),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SearchResponse:
    """
    Search across all user's meetings.
    Searches: title, description, transcript, speaker_transcript.
    Returns meetings ordered by relevance (created_at desc).
    """
    clean_q = q.strip()
    query_pattern = f"%{clean_q.lower()}%"

    search_filter = or_(
        func.lower(Meeting.title).like(query_pattern),
        func.lower(func.coalesce(Meeting.description, "")).like(query_pattern),
        func.lower(func.coalesce(Meeting.transcript, "")).like(query_pattern),
        func.lower(func.coalesce(Meeting.speaker_transcript, "")).like(query_pattern),
    )

    user_filter = Meeting.uploaded_by == current_user.id

    stmt = (
        select(Meeting)
        .filter(user_filter, search_filter)
        .order_by(Meeting.created_at.desc())
        .offset(skip)
        .limit(limit)
    )
    result = await db_execute(db, stmt)
    meetings = result.scalars().all()

    count_stmt = (
        select(func.count(Meeting.id))
        .filter(user_filter, search_filter)
    )
    count_result = await db_execute(db, count_stmt)
    total = count_result.scalar_one_or_none() or 0

    return SearchResponse(
        results=[
            MeetingSearchResult(
                id=m.id,
                title=m.title,
                description=m.description,
                status=m.status,
                progress=m.progress,
                created_at=m.created_at,
            )
            for m in meetings
        ],
        total=total,
        query=clean_q,
    )


@router.get(
    "/meetings/search",
    response_model=SearchResponse,
    summary="Search within meetings",
)
async def search_meetings(
    q: str = Query(..., min_length=1, description="Search query"),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SearchResponse:
    """
    Alias for /search — kept for backward compatibility if frontend expects this route.
    """
    return await search_global(q=q, skip=skip, limit=limit, db=db, current_user=current_user)


class FilterResponse(BaseModel):
    results: List[MeetingSearchResult]
    total: int
    filters: dict


@router.get(
    "/meetings/filter",
    response_model=FilterResponse,
    summary="Filter meetings by status, owner, date range",
)
async def filter_meetings(
    status: Optional[str] = Query(None, description="Filter by status (e.g., 'completed')"),
    from_date: Optional[datetime] = Query(None, description="Start date (ISO 8601)"),
    to_date: Optional[datetime] = Query(None, description="End date (ISO 8601)"),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FilterResponse:
    """
    Filter meetings by multiple criteria.
    All filters are AND-ed together.
    Users can only see their own meetings.
    """
    conditions = [Meeting.uploaded_by == current_user.id]
    filters_applied = {}

    if status:
        conditions.append(Meeting.status == status)
        filters_applied["status"] = status

    if from_date:
        conditions.append(Meeting.created_at >= from_date)
        filters_applied["from_date"] = from_date.isoformat()

    if to_date:
        conditions.append(Meeting.created_at <= to_date)
        filters_applied["to_date"] = to_date.isoformat()

    stmt = (
        select(Meeting)
        .filter(*conditions)
        .order_by(Meeting.created_at.desc())
        .offset(skip)
        .limit(limit)
    )
    result = await db_execute(db, stmt)
    meetings = result.scalars().all()

    count_stmt = select(func.count(Meeting.id)).filter(*conditions)
    count_res = await db_execute(db, count_stmt)
    total = count_res.scalar_one_or_none() or 0

    return FilterResponse(
        results=[
            MeetingSearchResult(
                id=m.id,
                title=m.title,
                description=m.description,
                status=m.status,
                progress=m.progress,
                created_at=m.created_at,
            )
            for m in meetings
        ],
        total=total,
        filters=filters_applied,
    )
