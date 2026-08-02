"""
backend/routes/search.py

Phase 5 Module 6 — Search and filter APIs.

Endpoints:
  GET /search                  — Full-text search across meetings
  GET /meetings/search         — Meeting-scoped search (title, description, transcript)
  GET /meetings/filter         — Filter meetings by status, owner, date range

All endpoints require authentication via get_current_user.
Users can only search/filter their own meetings.
"""

from __future__ import annotations

import logging
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import or_
from sqlalchemy.orm import Session

from backend.auth.dependencies import get_current_user
from backend.database.database import get_db
from backend.models.meeting import Meeting, MeetingStatus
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
    description: Optional[str]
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
def search_global(
    q: str = Query(..., min_length=1, description="Search query"),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SearchResponse:
    """
    Search across all user's meetings.
    Searches: title, description, transcript (if present).
    Returns meetings ordered by relevance (created_at desc for now).
    """
    query_lower = f"%{q.lower()}%"

    results = (
        db.query(Meeting)
        .filter(
            Meeting.uploaded_by == current_user.id,
            or_(
                Meeting.title.ilike(query_lower),
                Meeting.description.ilike(query_lower),
                Meeting.transcript.ilike(query_lower),
            ),
        )
        .order_by(Meeting.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )

    total = (
        db.query(Meeting)
        .filter(
            Meeting.uploaded_by == current_user.id,
            or_(
                Meeting.title.ilike(query_lower),
                Meeting.description.ilike(query_lower),
                Meeting.transcript.ilike(query_lower),
            ),
        )
        .count()
    )

    return SearchResponse(
        results=results,
        total=total,
        query=q,
    )


@router.get(
    "/meetings/search",
    response_model=SearchResponse,
    summary="Search within meetings",
)
def search_meetings(
    q: str = Query(..., min_length=1, description="Search query"),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SearchResponse:
    """
    Alias for /search — kept for backward compatibility if frontend expects this route.
    """
    return search_global(q=q, skip=skip, limit=limit, db=db, current_user=current_user)


class FilterResponse(BaseModel):
    results: List[MeetingSearchResult]
    total: int
    filters: dict


@router.get(
    "/meetings/filter",
    response_model=FilterResponse,
    summary="Filter meetings by status, owner, date range",
)
def filter_meetings(
    status: Optional[str] = Query(None, description="Filter by status (e.g., 'completed')"),
    from_date: Optional[datetime] = Query(None, description="Start date (ISO 8601)"),
    to_date: Optional[datetime] = Query(None, description="End date (ISO 8601)"),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FilterResponse:
    """
    Filter meetings by multiple criteria.
    All filters are AND-ed together.
    Users can only see their own meetings.
    """
    query = db.query(Meeting).filter(Meeting.uploaded_by == current_user.id)

    filters_applied = {}

    if status:
        query = query.filter(Meeting.status == status)
        filters_applied["status"] = status

    if from_date:
        query = query.filter(Meeting.created_at >= from_date)
        filters_applied["from_date"] = from_date.isoformat()

    if to_date:
        query = query.filter(Meeting.created_at <= to_date)
        filters_applied["to_date"] = to_date.isoformat()

    total = query.count()
    results = (
        query
        .order_by(Meeting.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )

    return FilterResponse(
        results=results,
        total=total,
        filters=filters_applied,
    )
