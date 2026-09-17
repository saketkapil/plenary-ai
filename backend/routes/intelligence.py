from fastapi import APIRouter, Depends, HTTPException, Body
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional
from pydantic import BaseModel

from backend.database.database import get_db, SessionLocal
from backend.services.agents.schemas import MeetingIntelligenceResult
from backend.models.meeting import Meeting
from backend.auth.dependencies import get_current_user
from backend.models.user import User

router = APIRouter(prefix="/meetings", tags=["intelligence"])


class IntelligenceRequest(BaseModel):
    """Optional request body for intelligence endpoint."""
    include_timeline: bool = True
    include_speaker_insights: bool = True
    include_insights: bool = True
    include_recommendations: bool = True


@router.post("/{meeting_id}/intelligence")
async def get_meeting_intelligence(
    meeting_id: int,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
    body: Optional[IntelligenceRequest] = None,
) -> MeetingIntelligenceResult:
    """
    Get AI intelligence for a meeting.

    Returns executive brief, summary, action items, decisions,
    risk analysis, timeline, speaker insights, and recommendations.
    """
    # Support both sync (SQLite) and async (PostgreSQL) sessions
    from sqlalchemy.ext.asyncio import AsyncSession as _AsyncSession
    if isinstance(db, _AsyncSession):
        result = await db.execute(
            select(Meeting).filter(Meeting.id == meeting_id)
        )
        meeting = result.scalars().first()
    else:
        meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()

    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    is_admin = getattr(current_user, "role", "user") == "admin" or getattr(current_user, "is_admin", False)
    if meeting.uploaded_by != current_user.id and not is_admin:
        raise HTTPException(status_code=403, detail="Not authorized to access this meeting")

    # Use request body options or defaults
    options = body or IntelligenceRequest()

    # Orchestrator uses sync SQLAlchemy — open a dedicated sync session
    sync_db = SessionLocal()
    try:
        from backend.services.agents.orchestrator import run_meeting_intelligence
        from backend.services.agents.schemas import AgentCapability
        intelligence_result = run_meeting_intelligence(
            meeting_id=meeting_id,
            requested_caps=[
                AgentCapability.SUMMARIZER,
                AgentCapability.ACTION_ITEM,
                AgentCapability.DECISION,
                AgentCapability.RISK,
                AgentCapability.INSIGHTS,
                AgentCapability.RECOMMENDATIONS,
            ],
            db=sync_db,
            user_id=current_user.id,
            include_timeline=options.include_timeline,
            include_speaker_insights=options.include_speaker_insights,
            include_insights=options.include_insights,
            include_recommendations=options.include_recommendations,
        )
    finally:
        sync_db.close()

    return intelligence_result
