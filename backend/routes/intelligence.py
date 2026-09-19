from fastapi import APIRouter, Depends, HTTPException, Body, status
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
        from backend.services.agents.persistence import persist_intelligence_result
        persist_intelligence_result(sync_db, meeting_id, intelligence_result)
    finally:
        sync_db.close()

    return intelligence_result


@router.get("/{meeting_id}/intelligence")
async def get_cached_meeting_intelligence(
    meeting_id: int,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> MeetingIntelligenceResult:
    """Get cached AI intelligence for a meeting."""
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

    sync_db = SessionLocal()
    try:
        from backend.services.agents.memory import agent_memory
        cached = agent_memory.get_meeting_cache(sync_db, meeting_id, "full_result")
        if cached:
            return cached

        from backend.models.summary import Summary
        from backend.models.action_item import ActionItem
        from backend.models.key_decision import KeyDecision
        from backend.services.agents.schemas import (
            MeetingIntelligenceResult,
            SummarizerOutput,
            ActionItemOutput,
            DecisionOutput,
            RiskOutput,
            AgentActionItem,
            AgentDecision,
            AgentRisk,
            Severity,
        )

        db_summary = sync_db.query(Summary).filter(Summary.meeting_id == meeting_id).first()
        if db_summary and db_summary.summary:
            db_actions = sync_db.query(ActionItem).filter(ActionItem.meeting_id == meeting_id).all()
            db_decisions = sync_db.query(KeyDecision).filter(KeyDecision.meeting_id == meeting_id).all()

            timeline_cached = agent_memory.get_meeting_cache(sync_db, meeting_id, "timeline")
            speaker_insights_cached = agent_memory.get_meeting_cache(sync_db, meeting_id, "speaker_insights")
            insights_cached = agent_memory.get_meeting_cache(sync_db, meeting_id, "insights")
            recs_cached = agent_memory.get_meeting_cache(sync_db, meeting_id, "recommendations")
            risks_cached = agent_memory.get_meeting_cache(sync_db, meeting_id, "risk")

            # If risks are not cached in agent memory, extract them directly from the summary
            if not risks_cached and db_summary.summary:
                import re
                risks_section = re.search(r"### Risks.*?\n(.*?)(?=\n###|\Z)", db_summary.summary, re.DOTALL | re.IGNORECASE)
                if risks_section:
                    lines = [l.strip().lstrip("-* ").strip() for l in risks_section.group(1).split("\n") if l.strip().startswith(("-", "*"))]
                    parsed_risks = []
                    for line in lines:
                        if not line or "none identified" in line.lower():
                            continue
                        parsed_risks.append(
                            AgentRisk(
                                description=line,
                                risk=line,
                                risk_type="risk",
                                severity=Severity.MEDIUM,
                                mitigation=None,
                                owner=None,
                            )
                        )
                    if parsed_risks:
                        risks_cached = RiskOutput(
                            schema_version="1.0",
                            risks=parsed_risks,
                            total=len(parsed_risks),
                            critical_count=0,
                        )

            summary_out = SummarizerOutput(
                executive_summary=db_summary.summary[:500] if len(db_summary.summary) > 500 else db_summary.summary,
                executive_brief=db_summary.summary,
                detailed_summary=db_summary.summary,
                key_highlights=[],
            )
            action_items_out = ActionItemOutput(
                action_items=[
                    AgentActionItem(
                        task=a.task or "",
                        owner=a.assignee,
                        deadline=a.due_date,
                        status=a.status or "open",
                    )
                    for a in db_actions
                ]
            )
            decisions_out = DecisionOutput(
                decisions=[
                    AgentDecision(
                        decision=d.decision or "",
                        description=d.decision or "",
                        participants=[d.speaker] if getattr(d, "speaker", None) else [],
                    )
                    for d in db_decisions
                ]
            )

            # Reconstruct timeline and speaker insights if missing
            if not timeline_cached or not speaker_insights_cached:
                try:
                    from backend.models.meeting_chunk import MeetingChunk
                    from backend.services.agents.state import ChunkContext
                    chunks = (
                        sync_db.query(MeetingChunk)
                        .filter(MeetingChunk.meeting_id == meeting_id)
                        .order_by(MeetingChunk.chunk_index)
                        .all()
                    )
                    chunk_contexts = [
                        ChunkContext(
                            chunk_id=c.chunk_index,
                            speaker=c.speaker or "Speaker",
                            start_time=c.start_time or 0.0,
                            end_time=c.end_time or 0.0,
                            text=c.text or "",
                            word_count=len((c.text or "").split()),
                        )
                        for c in chunks
                    ]

                    if not timeline_cached and chunk_contexts:
                        from backend.services.agents.timeline import generate_timeline
                        timeline_cached = generate_timeline(
                            action_items=action_items_out,
                            decisions=decisions_out,
                            risks=risks_cached,
                            chunks=chunk_contexts,
                            topic_summaries=[],
                        )

                    if not speaker_insights_cached and chunk_contexts:
                        from backend.services.agents.speaker_insights import generate_speaker_insights
                        speaker_insights_cached = generate_speaker_insights(
                            chunks=chunk_contexts,
                            action_items=action_items_out,
                            decisions=decisions_out,
                        )
                except Exception as exc:
                    import logging
                    logging.getLogger(__name__).warning("Could not reconstruct timeline/speaker metrics: %s", exc)

            return MeetingIntelligenceResult(
                meeting_id=meeting_id,
                summary=summary_out,
                action_items=action_items_out,
                decisions=decisions_out,
                risks=risks_cached,
                timeline=timeline_cached,
                speaker_insights=speaker_insights_cached,
                insights=insights_cached,
                recommendations=recs_cached,
            )

        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Intelligence not yet generated for this meeting",
        )
    finally:
        sync_db.close()
