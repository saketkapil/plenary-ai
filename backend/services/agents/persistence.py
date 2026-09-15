"""
backend/services/agents/persistence.py

Persists MeetingIntelligenceResult data into primary relational tables:
- summaries (Summary)
- action_items (ActionItem)
- key_decisions (KeyDecision)
- meetings.description (Meeting)
"""

from __future__ import annotations

import logging
from sqlalchemy.orm import Session
from backend.models.meeting import Meeting
from backend.models.summary import Summary
from backend.models.action_item import ActionItem
from backend.models.key_decision import KeyDecision
from backend.services.agents.schemas import MeetingIntelligenceResult
from backend.config import settings

logger = logging.getLogger(__name__)


def persist_intelligence_result(db: Session, meeting_id: int, result: MeetingIntelligenceResult) -> None:
    """Persist generated intelligence into standard DB tables."""
    if not db or not result:
        return

    try:
        # 1. Persist Summary
        if result.summary:
            summary_text = (
                result.summary.detailed_summary
                or result.summary.executive_summary
                or result.summary.executive_brief
            )
            if summary_text:
                existing_summary = db.query(Summary).filter(Summary.meeting_id == meeting_id).first()
                if existing_summary:
                    existing_summary.summary = summary_text
                    existing_summary.model_used = settings.GROQ_MODEL
                else:
                    db.add(
                        Summary(
                            meeting_id=meeting_id,
                            summary=summary_text,
                            model_used=settings.GROQ_MODEL,
                        )
                    )

        # 2. Persist Action Items
        if result.action_items and result.action_items.action_items:
            db.query(ActionItem).filter(ActionItem.meeting_id == meeting_id).delete()
            for item in result.action_items.action_items:
                db.add(
                    ActionItem(
                        meeting_id=meeting_id,
                        task=item.task,
                        assignee=item.owner,
                        status=item.status or "open",
                    )
                )

        # 3. Persist Decisions
        if result.decisions and result.decisions.decisions:
            db.query(KeyDecision).filter(KeyDecision.meeting_id == meeting_id).delete()
            for item in result.decisions.decisions:
                db.add(
                    KeyDecision(
                        meeting_id=meeting_id,
                        decision=item.description,
                        speaker=", ".join(item.participants) if item.participants else None,
                        timestamp=item.source.start_time if item.source else None,
                    )
                )

        # 4. Update Meeting description if empty or default
        if result.summary:
            brief = result.summary.executive_brief or result.summary.executive_summary
            if brief:
                meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
                if meeting and (not meeting.description or meeting.description.startswith("Meeting")):
                    meeting.description = brief

        db.commit()
        logger.info("Successfully persisted intelligence records for meeting=%d", meeting_id)
    except Exception as exc:
        db.rollback()
        logger.error("Failed to persist intelligence result for meeting=%d: %s", meeting_id, exc, exc_info=True)
