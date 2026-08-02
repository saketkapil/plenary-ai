"""
backend/routes/analytics.py

Backend Support 6 — AI analytics dashboard.

Endpoints:
  GET /analytics/models  — Model usage and performance
  GET /analytics/cache   — Cache hit/miss breakdown
  GET /analytics/tokens  — Token usage by model/agent
  GET /analytics/costs   — Cost breakdown by model/user

All endpoints are read-only aggregates.  They return empty/zero data for
any table that hasn't been written yet (token_usage, ai_costs,
model_routing_log) — that is expected while AI-side integration is pending.

Session strategy: these are sync endpoints that open their own short-lived
SessionLocal() connection so they work identically under both SQLite (tests)
and PostgreSQL (production) without async complexity.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import cast, func, Integer as SAInteger
from sqlalchemy.orm import Session

from backend.database.database import get_db
from backend.models.platform import AICost, ModelRoutingLog, TokenUsage
from backend.models.user import User
from backend.services.agents.memory import AgentOutputCache

router = APIRouter(prefix="/analytics", tags=["Analytics"])
logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Response schemas
# ---------------------------------------------------------------------------

class ModelPerformanceItem(BaseModel):
    model_name: str
    call_count: int
    avg_latency: float
    avg_quality_score: float
    last_used: Optional[datetime]


class CacheAnalytics(BaseModel):
    total_entries: int
    hit_count: int
    miss_count: int
    hit_rate: float
    by_capability: Dict[str, Dict[str, int]]


class TokenAnalytics(BaseModel):
    total_tokens: int
    by_model: Dict[str, int]
    by_agent: Dict[str, int]
    latest_entry: Optional[datetime]


class CostAnalytics(BaseModel):
    total_cost_usd: float
    by_model: Dict[str, float]
    by_user: Dict[str, float]
    latest_entry: Optional[datetime]


# ---------------------------------------------------------------------------
# Endpoints — sync, Session-based (compatible with both SQLite and Postgres)
# ---------------------------------------------------------------------------

@router.get("/models", response_model=List[ModelPerformanceItem],
            summary="Model performance analytics")
def get_model_analytics(
    days: int = 7,
    db: Session = Depends(get_db),
) -> List[ModelPerformanceItem]:
    """
    Return model performance over the last N days.
    Based on model_routing_log — may be empty until Model Router is wired.
    """
    cutoff = datetime.utcnow() - timedelta(days=days)
    rows = (
        db.query(
            ModelRoutingLog.selected_model.label("model"),
            func.count().label("call_count"),
            func.avg(ModelRoutingLog.latency).label("avg_latency"),
            func.avg(ModelRoutingLog.quality_score).label("avg_quality"),
            func.max(ModelRoutingLog.timestamp).label("last_used"),
        )
        .filter(ModelRoutingLog.timestamp >= cutoff)
        .group_by(ModelRoutingLog.selected_model)
        .all()
    )
    return [
        ModelPerformanceItem(
            model_name=r.model or "unknown",
            call_count=r.call_count,
            avg_latency=round(r.avg_latency or 0.0, 3),
            avg_quality_score=round(r.avg_quality or 0.0, 2),
            last_used=r.last_used,
        )
        for r in rows
    ]


@router.get("/cache", response_model=CacheAnalytics,
            summary="Agent cache analytics")
def get_cache_analytics(db: Session = Depends(get_db)) -> CacheAnalytics:
    """
    Return agent_output_cache hit/miss statistics and per-capability breakdown.
    """
    total = db.query(AgentOutputCache).count()
    hit_count = (
        db.query(AgentOutputCache)
        .filter(AgentOutputCache.cache_hit == True)  # noqa: E712
        .count()
    )
    miss_count = total - hit_count
    hit_rate = (hit_count / total * 100) if total > 0 else 0.0

    cap_rows = (
        db.query(
            AgentOutputCache.capability.label("capability"),
            func.count().label("total"),
            func.sum(cast(AgentOutputCache.cache_hit, SAInteger)).label("hits"),
        )
        .group_by(AgentOutputCache.capability)
        .all()
    )
    by_capability: Dict[str, Dict[str, int]] = {}
    for row in cap_rows:
        by_capability[row.capability or "unknown"] = {
            "hits": int(row.hits or 0),
            "total": int(row.total or 0),
        }

    return CacheAnalytics(
        total_entries=total,
        hit_count=hit_count,
        miss_count=miss_count,
        hit_rate=round(hit_rate, 2),
        by_capability=by_capability,
    )


@router.get("/tokens", response_model=TokenAnalytics,
            summary="Token usage analytics")
def get_token_analytics(db: Session = Depends(get_db)) -> TokenAnalytics:
    """
    Return token usage aggregated by model and agent.
    May be empty until teammate's Token Manager is integrated.
    """
    total_tokens = db.query(func.sum(TokenUsage.tokens)).scalar() or 0

    model_rows = (
        db.query(TokenUsage.model.label("model"),
                 func.sum(TokenUsage.tokens).label("tokens"))
        .filter(TokenUsage.model.isnot(None))
        .group_by(TokenUsage.model)
        .all()
    )
    by_model: Dict[str, int] = {
        r.model or "unknown": int(r.tokens or 0) for r in model_rows
    }

    agent_rows = (
        db.query(TokenUsage.agent.label("agent"),
                 func.sum(TokenUsage.tokens).label("tokens"))
        .filter(TokenUsage.agent.isnot(None))
        .group_by(TokenUsage.agent)
        .all()
    )
    by_agent: Dict[str, int] = {
        r.agent or "unknown": int(r.tokens or 0) for r in agent_rows
    }

    latest = db.query(func.max(TokenUsage.timestamp)).scalar()
    return TokenAnalytics(
        total_tokens=int(total_tokens),
        by_model=by_model,
        by_agent=by_agent,
        latest_entry=latest,
    )


@router.get("/costs", response_model=CostAnalytics,
            summary="Cost tracking analytics")
def get_cost_analytics(db: Session = Depends(get_db)) -> CostAnalytics:
    """
    Return cost tracking aggregated by model and user.
    May be empty until teammate's Cost Tracker is integrated.
    """
    total_cost = db.query(func.sum(AICost.cost)).scalar() or 0.0

    model_rows = (
        db.query(AICost.model.label("model"),
                 func.sum(AICost.cost).label("cost"))
        .filter(AICost.model.isnot(None))
        .group_by(AICost.model)
        .all()
    )
    by_model: Dict[str, float] = {
        r.model or "unknown": round(r.cost or 0.0, 2) for r in model_rows
    }

    user_rows = (
        db.query(User.full_name.label("user"),
                 func.sum(AICost.cost).label("cost"))
        .join(AICost, AICost.user_id == User.id)
        .group_by(User.full_name)
        .all()
    )
    by_user: Dict[str, float] = {
        r.user or "unknown": round(r.cost or 0.0, 2) for r in user_rows
    }

    latest = db.query(func.max(AICost.timestamp)).scalar()
    return CostAnalytics(
        total_cost_usd=round(float(total_cost), 2),
        by_model=by_model,
        by_user=by_user,
        latest_entry=latest,
    )
