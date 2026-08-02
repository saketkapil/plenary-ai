from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from backend.database.database import get_db
from backend.services.agents.orchestrator import run_meeting_intelligence
from backend.services.agents.schemas import AgentCapability, MeetingIntelligenceResult
from backend.models.meeting import Meeting
from backend.models.processing_log import ProcessingLog

router = APIRouter(prefix="/meetings", tags=["intelligence"])

@router.post("/{meeting_id}/intelligence")
def get_meeting_intelligence(
    meeting_id: int,
    db: Session = Depends(get_db),
) -> MeetingIntelligenceResult:
    """
    Get AI intelligence for a meeting.
    
    Returns:
    - Executive brief (one-liner action summary)
    - Timeline (key moments with timestamps)
    - Speaker insights (per-speaker participation)
    - Meeting insights (sentiment, tensions, effectiveness)
    - Recommendations (2-4 process-level next steps)
    """
    meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")
    
    result = run_meeting_intelligence(
        meeting_id=meeting_id,
        requested_caps=[
            AgentCapability.SUMMARIZER,
            AgentCapability.ACTION_ITEM,
            AgentCapability.DECISION,
            AgentCapability.RISK,
            AgentCapability.INSIGHTS,
            AgentCapability.RECOMMENDATIONS,
        ],
        db=db,
        include_timeline=True,
        include_speaker_insights=True,
        include_insights=True,
        include_recommendations=True,
    )
    
    return result
