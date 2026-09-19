"""
backend/services/agents/memory.py

Phase 4 — Agent Memory Layer.

Three tiers of memory, each with a distinct scope and persistence strategy:

┌─────────────────────────────────────────────────────────────────────┐
│ Tier 1 — Conversation Memory (per chat session, in-process)         │
│   Short-term turn history for the QA agent's multi-turn dialogue.   │
│   Lives in-process; survives across graph invocations in the same   │
│   process lifetime. Keyed by (meeting_id, session_id).              │
├─────────────────────────────────────────────────────────────────────┤
│ Tier 2 — Meeting Memory (per meeting, persisted to DB)              │
│   Durable cache of prior agent outputs so re-running one agent      │
│   doesn't require re-running all. Serialised as JSON in the         │
│   meeting_agent_cache table (see AgentOutputCache model below).     │
├─────────────────────────────────────────────────────────────────────┤
│ Tier 3 — Cross-Meeting Context (per user/team, in-process cache)    │
│   Lightweight in-process registry of recurring patterns (repeated   │
│   action items, cross-meeting decisions). Scoped for future use     │
│   and populated lazily when meetings share a user_id.               │
└─────────────────────────────────────────────────────────────────────┘

Public API
----------
    mem = AgentMemory()

    # Tier 1
    history = mem.get_conversation(meeting_id, session_id)
    mem.save_conversation(meeting_id, session_id, messages)

    # Tier 2
    cached = mem.get_meeting_cache(db, meeting_id, capability)
    mem.save_meeting_cache(db, meeting_id, capability, output)

    # Tier 3
    ctx = mem.get_cross_meeting_context(user_id)
    mem.update_cross_meeting_context(user_id, meeting_id, result)
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage
from sqlalchemy import Column, Boolean, DateTime, Integer, String, Text, func
from sqlalchemy.orm import Session

from backend.database.database import Base
from backend.services.agents.schemas import (
    ActionItemOutput,
    AgentCapability,
    DecisionOutput,
    FollowUpOutput,
    InsightsOutput,
    MeetingIntelligenceResult,
    QAOutput,
    RecommendationOutput,
    RiskOutput,
    SpeakerInsightsOutput,
    SummarizerOutput,
    TimelineOutput,
)

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# DB model — meeting agent output cache (Tier 2)
# ---------------------------------------------------------------------------

class AgentOutputCache(Base):
    """
    Stores serialised agent outputs keyed by (meeting_id, capability).
    One row per agent per meeting — upserted on each successful run.

    Phase 5 Backend Support 1: extended with cache_hit, cache_key, cache_expiry.
    """
    __tablename__ = "agent_output_cache"

    id          = Column(Integer, primary_key=True, index=True)
    meeting_id  = Column(Integer, nullable=False, index=True)
    capability  = Column(String(50), nullable=False)   # AgentCapability value
    output_json = Column(Text, nullable=False)
    schema_ver  = Column(String(10), nullable=False, default="1.0")
    # Phase 5 BS1: cache metadata columns
    cache_hit   = Column(Boolean, nullable=False, default=False, server_default="false")
    cache_key   = Column(String(512), nullable=True)
    cache_expiry = Column(DateTime(timezone=True), nullable=True)
    created_at  = Column(DateTime(timezone=True), server_default=func.now())
    updated_at  = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )


# ---------------------------------------------------------------------------
# Schema → output class mapping
# ---------------------------------------------------------------------------

_SCHEMA_MAP: Dict[str, Any] = {
    AgentCapability.SUMMARIZER.value:      SummarizerOutput,
    AgentCapability.ACTION_ITEM.value:     ActionItemOutput,
    AgentCapability.DECISION.value:        DecisionOutput,
    AgentCapability.RISK.value:            RiskOutput,
    AgentCapability.QA.value:              QAOutput,
    AgentCapability.FOLLOW_UP.value:       FollowUpOutput,
    AgentCapability.INSIGHTS.value:        InsightsOutput,
    AgentCapability.RECOMMENDATIONS.value: RecommendationOutput,
    "timeline":                            TimelineOutput,
    "speaker_insights":                    SpeakerInsightsOutput,
    "full_result":                         MeetingIntelligenceResult,
}

# ---------------------------------------------------------------------------
# Message serialisation helpers
# ---------------------------------------------------------------------------

def _serialise_messages(messages: List[BaseMessage]) -> List[Dict[str, str]]:
    return [
        {"role": "human" if isinstance(m, HumanMessage) else "ai",
         "content": m.content}
        for m in messages
    ]


def _deserialise_messages(data: List[Dict[str, str]]) -> List[BaseMessage]:
    result: List[BaseMessage] = []
    for item in data:
        if item.get("role") == "human":
            result.append(HumanMessage(content=item["content"]))
        else:
            result.append(AIMessage(content=item["content"]))
    return result


# ---------------------------------------------------------------------------
# AgentMemory
# ---------------------------------------------------------------------------

class AgentMemory:
    """
    Unified memory manager for all three tiers.

    Tier 1 and Tier 3 are in-process (no DB required).
    Tier 2 requires a SQLAlchemy Session.
    """

    def __init__(self) -> None:
        # Tier 1: {(meeting_id, session_id): List[BaseMessage]}
        self._conversations: Dict[tuple, List[BaseMessage]] = {}
        # Tier 3: {user_id: CrossMeetingContext}
        self._cross_meeting: Dict[int, "CrossMeetingContext"] = {}

    # ------------------------------------------------------------------
    # Tier 1 — Conversation Memory
    # ------------------------------------------------------------------

    def get_conversation(
        self,
        meeting_id: int,
        session_id: str,
    ) -> List[BaseMessage]:
        """Return the chat history for a specific session."""
        return list(self._conversations.get((meeting_id, session_id), []))

    def save_conversation(
        self,
        meeting_id: int,
        session_id: str,
        messages:   List[BaseMessage],
        max_turns:  int = 20,
    ) -> None:
        """
        Persist conversation history (in-process).
        Caps at *max_turns* message pairs to bound memory usage.
        """
        capped = messages[-(max_turns * 2):]   # each turn = 2 messages
        self._conversations[(meeting_id, session_id)] = capped
        logger.debug(
            "ConvMemory: saved %d messages for meeting=%d session=%s",
            len(capped), meeting_id, session_id,
        )

    def clear_conversation(self, meeting_id: int, session_id: str) -> None:
        self._conversations.pop((meeting_id, session_id), None)

    # ------------------------------------------------------------------
    # Tier 2 — Meeting Memory (DB-backed)
    # ------------------------------------------------------------------

    def get_meeting_cache(
        self,
        db:          Session,
        meeting_id:  int,
        capability:  Union[AgentCapability, str],
    ) -> Optional[Any]:
        """
        Return the cached Pydantic output for *capability* if it exists.
        Returns None when not cached or on deserialisation error.
        """
        cap_val = capability.value if hasattr(capability, "value") else str(capability)
        try:
            row = (
                db.query(AgentOutputCache)
                .filter(
                    AgentOutputCache.meeting_id == meeting_id,
                    AgentOutputCache.capability == cap_val,
                )
                .first()
            )
            if not row:
                return None

            schema_cls = _SCHEMA_MAP.get(cap_val)
            if not schema_cls:
                return None

            data = json.loads(row.output_json)
            return schema_cls(**data)

        except Exception as exc:
            logger.warning(
                "MeetingMemory: cache read failed (meeting=%d cap=%s): %s",
                meeting_id, cap_val, exc,
            )
            return None

    def save_meeting_cache(
        self,
        db:          Session,
        meeting_id:  int,
        capability:  Union[AgentCapability, str],
        output:      Any,           # any Pydantic agent output model
    ) -> None:
        """
        Upsert the agent output into the DB cache.
        Silently logs and returns on error (never raises).
        """
        cap_val = capability.value if hasattr(capability, "value") else str(capability)
        try:
            output_json = output.model_dump_json()
            row = (
                db.query(AgentOutputCache)
                .filter(
                    AgentOutputCache.meeting_id == meeting_id,
                    AgentOutputCache.capability == cap_val,
                )
                .first()
            )
            if row:
                row.output_json = output_json
                row.updated_at  = datetime.now(timezone.utc)
            else:
                row = AgentOutputCache(
                    meeting_id  = meeting_id,
                    capability  = cap_val,
                    output_json = output_json,
                    schema_ver  = "1.0",
                )
                db.add(row)
            db.commit()
            logger.debug(
                "MeetingMemory: saved %s for meeting=%d (%d bytes)",
                cap_val, meeting_id, len(output_json),
            )
        except Exception as exc:
            logger.warning(
                "MeetingMemory: cache write failed (meeting=%d cap=%s): %s",
                meeting_id, cap_val, exc,
            )
            db.rollback()

    def get_all_cached(
        self,
        db:         Session,
        meeting_id: int,
    ) -> Dict[str, Any]:
        """Return all cached outputs for a meeting as a dict keyed by capability."""
        result: Dict[str, Any] = {}
        for cap in AgentCapability:
            cached = self.get_meeting_cache(db, meeting_id, cap)
            if cached is not None:
                result[cap.value] = cached
        return result

    def invalidate_meeting_cache(
        self,
        db:         Session,
        meeting_id: int,
        capability: Optional[AgentCapability] = None,
    ) -> int:
        """
        Delete cached outputs. Pass *capability=None* to clear all agents
        for a meeting (e.g. after transcript reprocessing).
        """
        try:
            q = db.query(AgentOutputCache).filter(
                AgentOutputCache.meeting_id == meeting_id
            )
            if capability:
                q = q.filter(AgentOutputCache.capability == capability.value)
            count = q.delete(synchronize_session=False)
            db.commit()
            logger.info(
                "MeetingMemory: invalidated %d cache entries for meeting=%d",
                count, meeting_id,
            )
            return count
        except Exception as exc:
            logger.warning("MeetingMemory: invalidation failed: %s", exc)
            db.rollback()
            return 0

    # ------------------------------------------------------------------
    # Tier 3 — Cross-Meeting Context (in-process)
    # ------------------------------------------------------------------

    def get_cross_meeting_context(
        self,
        user_id: int,
    ) -> "CrossMeetingContext":
        """Return (or initialise) the cross-meeting context for a user."""
        if user_id not in self._cross_meeting:
            self._cross_meeting[user_id] = CrossMeetingContext(user_id=user_id)
        return self._cross_meeting[user_id]

    def update_cross_meeting_context(
        self,
        user_id:    int,
        meeting_id: int,
        result:     MeetingIntelligenceResult,
    ) -> None:
        """
        Update the cross-meeting context with the latest meeting result.
        Extracts recurring action items and cross-meeting decisions.
        """
        ctx = self.get_cross_meeting_context(user_id)
        ctx.ingest_meeting_result(meeting_id, result)
        logger.debug(
            "CrossMeetingMemory: updated user=%d from meeting=%d "
            "(total_actions=%d total_decisions=%d)",
            user_id, meeting_id,
            len(ctx.recurring_action_items),
            len(ctx.cross_meeting_decisions),
        )


# ---------------------------------------------------------------------------
# CrossMeetingContext — Tier 3 data container
# ---------------------------------------------------------------------------

class CrossMeetingContext:
    """
    In-process store of cross-meeting patterns for a single user/team.

    Currently tracks:
    - recurring_action_items: tasks that appear in > 1 meeting (by text similarity)
    - cross_meeting_decisions: all decisions across meetings (most recent first)
    - meeting_ids_seen: ordered list of meeting IDs processed

    This is scoped for future use — the QA and Follow-Up agents can optionally
    be given this context to answer questions like "what keeps coming up?"
    """

    def __init__(self, user_id: int) -> None:
        self.user_id = user_id
        self.meeting_ids_seen:         List[int]           = []
        self.recurring_action_items:   List[Dict[str, Any]] = []
        self.cross_meeting_decisions:  List[Dict[str, Any]] = []

    def ingest_meeting_result(
        self,
        meeting_id: int,
        result:     MeetingIntelligenceResult,
    ) -> None:
        if meeting_id in self.meeting_ids_seen:
            return
        self.meeting_ids_seen.append(meeting_id)

        # Accumulate action items (mark with meeting_id)
        if result.action_items:
            for item in result.action_items.action_items:
                self.recurring_action_items.append(
                    {**item.model_dump(), "meeting_id": meeting_id}
                )

        # Accumulate decisions (most recent first)
        if result.decisions:
            for dec in result.decisions.decisions:
                self.cross_meeting_decisions.insert(
                    0, {**dec.model_dump(), "meeting_id": meeting_id}
                )

        # Cap to avoid unbounded growth
        self.recurring_action_items  = self.recurring_action_items[-200:]
        self.cross_meeting_decisions = self.cross_meeting_decisions[-200:]

    def to_context_string(self, max_items: int = 10) -> str:
        """
        Render the cross-meeting context as a plain-text string
        suitable for injection into a prompt (future use by QA/Follow-Up).
        """
        parts: List[str] = []
        if self.cross_meeting_decisions:
            parts.append("=== Prior Decisions (cross-meeting) ===")
            for d in self.cross_meeting_decisions[:max_items]:
                parts.append(f"- [Meeting {d['meeting_id']}] {d['description']}")
        if self.recurring_action_items:
            parts.append("=== Open Action Items (cross-meeting) ===")
            for a in self.recurring_action_items[:max_items]:
                owner = a.get("owner") or "unassigned"
                parts.append(
                    f"- [Meeting {a['meeting_id']}] {a['task']} ({owner})"
                )
        return "\n".join(parts) if parts else ""


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------
agent_memory = AgentMemory()
