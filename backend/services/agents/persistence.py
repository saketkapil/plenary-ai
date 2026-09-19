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


def _clean_str(val: Optional[str]) -> Optional[str]:
    if not val or not isinstance(val, str):
        return val
    import re
    cleaned = re.sub(r"\*\*([^*]+)\*\*", r"\1", val)
    cleaned = re.sub(r"__([^_]+)__", r"\1", cleaned)
    cleaned = re.sub(r"[*_`]", "", cleaned)
    return cleaned.strip()


def persist_intelligence_result(db: Session, meeting_id: int, result: MeetingIntelligenceResult) -> None:
    """Persist generated intelligence into standard DB tables."""
    if not db or not result:
        return

    try:
        # 1. Persist Summary
        summary_text = None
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
        actions_saved = 0
        if result.action_items and result.action_items.action_items:
            db.query(ActionItem).filter(ActionItem.meeting_id == meeting_id).delete()
            for item in result.action_items.action_items:
                clean_t = _clean_str(item.task)
                if clean_t:
                    db.add(
                        ActionItem(
                            meeting_id=meeting_id,
                            task=clean_t,
                            assignee=_clean_str(item.owner),
                            status=item.status or "open",
                        )
                    )
                    actions_saved += 1

        # Fallback for action items if none persisted but summary has next steps
        if actions_saved == 0 and summary_text:
            import re
            lines = summary_text.split("\n")
            in_sec = False
            for l in lines:
                l_s = l.strip()
                if l_s.startswith("#"):
                    in_sec = bool(re.search(r"step|action|deliverable", l_s, re.I))
                    continue
                if in_sec:
                    if "|" in l_s and any(hdr in l_s.lower() for hdr in ["action |", "owner |", "deadline |", "task |", "decision |", "---"]):
                        continue
                    if l_s.startswith("-") or l_s.startswith("*") or re.match(r"^\d+\.", l_s):
                        t = _clean_str(re.sub(r"^[-*•\d+.]\s*", "", l_s))
                        if t:
                            t = t.strip("|").strip()
                        if t and "none identified" not in t.lower() and len(t) > 3 and not t.startswith("---"):
                            db.add(ActionItem(
                                meeting_id=meeting_id,
                                task=t,
                                assignee=None,
                                status="open",
                            ))
                            actions_saved += 1

        # 3. Persist Decisions
        decisions_saved = 0
        if result.decisions and result.decisions.decisions:
            db.query(KeyDecision).filter(KeyDecision.meeting_id == meeting_id).delete()
            for item in result.decisions.decisions:
                clean_d = _clean_str(item.description)
                if clean_d:
                    db.add(
                        KeyDecision(
                            meeting_id=meeting_id,
                            decision=clean_d,
                            speaker=", ".join(item.participants) if item.participants else None,
                            timestamp=item.source.start_time if item.source else None,
                        )
                    )
                    decisions_saved += 1

        # Fallback for decisions if none persisted but summary has decisions
        if decisions_saved == 0 and summary_text:
            import re
            lines = summary_text.split("\n")
            in_sec = False
            for l in lines:
                l_s = l.strip()
                if l_s.startswith("#"):
                    in_sec = bool(re.search(r"decision|consensus", l_s, re.I))
                    continue
                if in_sec and (l_s.startswith("-") or l_s.startswith("*") or re.match(r"^\d+\.", l_s)):
                    d = _clean_str(re.sub(r"^[-*•\d+.]\s*", "", l_s))
                    if d and "none identified" not in d.lower() and len(d) > 3:
                        db.add(KeyDecision(
                            meeting_id=meeting_id,
                            decision=d,
                        ))
                        decisions_saved += 1

        # 4. Update Meeting description if empty or default
        if result.summary:
            brief = result.summary.executive_brief or result.summary.executive_summary
            if brief:
                meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
                if meeting and (not meeting.description or meeting.description.startswith("Meeting")):
                    meeting.description = brief

        db.commit()
        logger.info(
            "Successfully persisted intelligence records for meeting=%d (actions=%d, decisions=%d)",
            meeting_id, actions_saved, decisions_saved,
        )
    except Exception as exc:
        db.rollback()
        logger.error("Failed to persist intelligence result for meeting=%d: %s", meeting_id, exc, exc_info=True)
