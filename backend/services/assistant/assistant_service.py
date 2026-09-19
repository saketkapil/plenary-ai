"""
backend/services/assistant/assistant_service.py

Platform Assistant Service — Role-Based Conversational Database & Meeting Intelligence.

Features:
- Admin Users: Full administrative access across all meetings, database statistics,
  user accounts, system health, action items, and cross-meeting intelligence.
- Standard Users: Strict isolation to their own meetings and account data.
  Attempts to query other users' data or global administrative stats are cleanly
  scoped or restricted.
- Grounded RAG + Database SQL Context + Groq LLM Generation.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Dict, List, Optional

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from backend.config import settings
from backend.models.action_item import ActionItem
from backend.models.key_decision import KeyDecision
from backend.models.meeting import Meeting, MeetingStatus
from backend.models.meeting_chunk import MeetingChunk
from backend.models.processing_log import ProcessingLog
from backend.models.summary import Summary
from backend.models.transcript import Transcript
from backend.models.user import User
from backend.services.ai.embeddings import EmbeddingService
from backend.services.rag.context_builder import ContextBuilder
from backend.services.rag.retriever import Retriever
from backend.services.rag.vector_store import SimilarChunk

logger = logging.getLogger(__name__)


@dataclass
class SourceChunk:
    """Context reference chunk surfaced to the API response."""
    meeting_id: Optional[int]
    meeting_title: Optional[str]
    speaker: Optional[str]
    start_time: Optional[float]
    end_time: Optional[float]
    text: str
    score: float


@dataclass
class AssistantResult:
    """Result returned by PlatformAssistantService.answer()."""
    answer: str
    sources: List[SourceChunk] = field(default_factory=list)
    scope: str = "global"  # "admin_global", "user_scoped", or "meeting_scoped"
    role: str = "user"


_ADMIN_SYSTEM_PROMPT = """\
You are Plenary AI Executive Platform Assistant.
You have administrative intelligence and direct access to live platform database records and meeting data.

Rules:
1. Provide accurate, authoritative, and direct answers using the LIVE DATABASE CONTEXT and MEETING TRANSCRIPTS below.
2. Format lists and statistics cleanly with markdown (bullet points, bold key figures).
3. If asked about counts, users, or meeting statuses, reference the exact numbers and names from the context.
4. If meeting transcripts or speaker statements are cited, include the meeting title, speaker, and timestamp when available.
5. Be concise, professional, and clear.
"""

_USER_SYSTEM_PROMPT = """\
You are Plenary AI Personal Workspace Assistant.
You assist the user with questions about their own meetings, transcripts, action items, and workspace intelligence.

Rules:
1. Provide accurate and direct answers based on the USER'S PERSONAL WORKSPACE CONTEXT and MEETING TRANSCRIPTS below.
2. Strict Privacy / Boundary: You ONLY have access to this user's personal meetings and records.
   If the user asks about other users, system-wide admin metrics, or platform administration, politely explain:
   "As your workspace assistant, I only have access to your personal meetings and data. I cannot access platform-wide administrative statistics or other users' accounts."
3. Format information cleanly with markdown (bullet points, bold highlights).
4. Be helpful, concise, and professional.
"""

_MEETING_SYSTEM_PROMPT = """\
You are Plenary AI Meeting Assistant.
You are answering questions grounded specifically in this meeting's session details, transcripts, action items, and decisions.

Rules:
1. Answer directly and precisely from the MEETING CONTEXT provided.
2. Cite speaker names and timestamps (e.g. "at 00:02:15") when available.
3. If information is not present in this meeting, state: "That information was not discussed in this meeting."
4. Be concise and structured.
"""


class PlatformAssistantService:
    """
    Unified AI Assistant engine providing role-aware database and meeting intelligence.
    """

    def __init__(
        self,
        retriever: Optional[Retriever] = None,
        context_builder: Optional[ContextBuilder] = None,
    ) -> None:
        self._embedder = EmbeddingService.from_settings()
        self._retriever = retriever or Retriever(embedding_service=self._embedder)
        self._ctx_builder = context_builder or ContextBuilder()

    def answer(
        self,
        db: Session,
        question: str,
        user: User,
        meeting_id: Optional[int] = None,
    ) -> AssistantResult:
        """
        Main query handler.
        """
        clean_q = (question or "").strip()
        if not clean_q:
            return AssistantResult(
                answer="Please ask a question about your meetings or workspace.",
                sources=[],
                scope="empty",
                role=getattr(user, "role", "user"),
            )

        is_admin = getattr(user, "role", "user") == "admin" or getattr(user, "is_admin", False)
        user_role = "admin" if is_admin else "user"

        # ── 1. Single Meeting Scope ─────────────────────────────────────────
        if meeting_id is not None:
            return self._handle_single_meeting(db, clean_q, user, meeting_id, is_admin)

        # ── 2. Admin Global Scope ───────────────────────────────────────────
        if is_admin:
            return self._handle_admin_global(db, clean_q, user)

        # ── 3. Standard User Scoped ─────────────────────────────────────────
        return self._handle_user_scoped(db, clean_q, user)

    # ------------------------------------------------------------------
    # Single Meeting Handler
    # ------------------------------------------------------------------
    def _handle_single_meeting(
        self,
        db: Session,
        question: str,
        user: User,
        meeting_id: int,
        is_admin: bool,
    ) -> AssistantResult:
        # If admin asks a platform or database question while in a meeting, route to admin global handler
        if is_admin:
            q_lower = question.lower()
            if any(k in q_lower for k in [
                "how many meeting", "total meeting", "all meeting", "total user", "how many user",
                "registered user", "platform", "system health", "admin stats", "database"
            ]):
                return self._handle_admin_global(db, question, user)

        # Non-admin users are strictly restricted to their own meeting content
        if not is_admin:
            q_lower = question.lower()
            if any(k in q_lower for k in [
                "total user", "how many user", "registered user", "other user", "database stats", "admin", "system health"
            ]):
                return AssistantResult(
                    answer="As a workspace member, you can only query this meeting's discussion, transcripts, action items, and decisions. Platform-wide database statistics are restricted to administrators.",
                    sources=[],
                    scope="user_restricted",
                    role="user",
                )

        meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
        if not meeting:
            return AssistantResult(
                answer=f"Meeting #{meeting_id} was not found.",
                sources=[],
                scope="meeting_scoped",
                role="admin" if is_admin else "user",
            )

        if meeting.uploaded_by != user.id and not is_admin:
            return AssistantResult(
                answer="You do not have permission to view or query this meeting.",
                sources=[],
                scope="meeting_scoped",
                role="user",
            )

        # Gather single meeting context
        action_items = db.query(ActionItem).filter(ActionItem.meeting_id == meeting_id).all()
        key_decisions = db.query(KeyDecision).filter(KeyDecision.meeting_id == meeting_id).all()
        summary_record = db.query(Summary).filter(Summary.meeting_id == meeting_id).order_by(Summary.id.desc()).first()

        # Vector search or transcript search
        sources: List[SourceChunk] = []
        try:
            chunks = self._retriever.retrieve_by_meeting(db=db, question=question, meeting_id=meeting_id, top_k=5)
            for c in chunks:
                sources.append(
                    SourceChunk(
                        meeting_id=meeting_id,
                        meeting_title=meeting.title,
                        speaker=c.speaker,
                        start_time=c.start_time,
                        end_time=c.end_time,
                        text=c.text,
                        score=round(c.score, 4),
                    )
                )
        except Exception as exc:
            logger.warning("[assistant] Vector search failed for meeting %d: %s", meeting_id, exc)

        context_lines = [
            f"MEETING TITLE: {meeting.title} (ID: {meeting.id})",
            f"STATUS: {meeting.status}",
            f"CREATED AT: {meeting.created_at}",
            f"DESCRIPTION: {meeting.description or 'None'}",
            f"DURATION: {meeting.duration or 'Not recorded'} seconds",
        ]

        if summary_record and summary_record.summary:
            context_lines.append(f"EXECUTIVE SUMMARY:\n{summary_record.summary}")

        if action_items:
            items_str = "\n".join([f"- Task: {ai.task} | Assignee: {ai.assignee or 'Unassigned'} | Status: {ai.status}" for ai in action_items])
            context_lines.append(f"ACTION ITEMS:\n{items_str}")

        if key_decisions:
            decisions_str = "\n".join([f"- Decision: {kd.decision} | Speaker: {kd.speaker or 'General'}" for kd in key_decisions])
            context_lines.append(f"KEY DECISIONS:\n{decisions_str}")

        if sources:
            sources_text = "\n".join([f"[{s.speaker or 'Speaker'} @ {s.start_time or 0}s]: {s.text}" for s in sources])
            context_lines.append(f"RELEVANT TRANSCRIPT EXCERPTS:\n{sources_text}")
        elif meeting.transcript:
            excerpt = meeting.transcript[:4000] + ("..." if len(meeting.transcript) > 4000 else "")
            context_lines.append(f"TRANSCRIPT EXCERPT:\n{excerpt}")

        full_context = "\n\n".join(context_lines)
        answer = self._call_groq(
            system_prompt=_MEETING_SYSTEM_PROMPT,
            context=full_context,
            question=question,
        )

        return AssistantResult(
            answer=answer,
            sources=sources,
            scope="meeting_scoped",
            role="admin" if is_admin else "user",
        )

    # ------------------------------------------------------------------
    # Admin Global Scope Handler
    # ------------------------------------------------------------------
    def _handle_admin_global(
        self,
        db: Session,
        question: str,
        user: User,
    ) -> AssistantResult:
        # 1. Total meetings and status breakdown
        all_meetings = db.query(Meeting).order_by(Meeting.created_at.desc()).all()
        total_meetings = len(all_meetings)

        status_counts: Dict[str, int] = {}
        for m in all_meetings:
            st = (m.status or "unknown").lower()
            status_counts[st] = status_counts.get(st, 0) + 1

        # 2. Total users and user accounts
        all_users = db.query(User).order_by(User.created_at.desc()).all()
        total_users = len(all_users)
        users_list_str = "\n".join([
            f"- User ID {u.id}: {u.full_name} ({u.email}) — Role: {u.role or ('admin' if u.is_admin else 'user')}"
            for u in all_users[:20]
        ])

        # 3. Meetings summary list
        meetings_list_str = "\n".join([
            f"- Meeting #{m.id}: '{m.title}' | Status: {m.status} | Created: {m.created_at.strftime('%b %d, %Y') if m.created_at else 'N/A'} | Owner ID: {m.uploaded_by}"
            for m in all_meetings[:30]
        ])

        # 4. Action items & key decisions overview
        action_items = db.query(ActionItem).order_by(ActionItem.created_at.desc()).limit(20).all()
        action_items_str = "\n".join([
            f"- Meeting #{ai.meeting_id}: {ai.task} (Assignee: {ai.assignee or 'Unassigned'}, Status: {ai.status})"
            for ai in action_items
        ]) if action_items else "No action items recorded."

        key_decisions = db.query(KeyDecision).order_by(KeyDecision.created_at.desc()).limit(20).all()
        key_decisions_str = "\n".join([
            f"- Meeting #{kd.meeting_id}: {kd.decision} (Speaker: {kd.speaker or 'General'})"
            for kd in key_decisions
        ]) if key_decisions else "No key decisions recorded."

        # 5. Semantic / Vector retrieval across all meetings
        sources: List[SourceChunk] = []
        try:
            chunks = self._retriever.retrieve(db=db, question=question, meeting_id=None)
            meeting_map = {m.id: m.title for m in all_meetings}
            for c in chunks[:5]:
                sources.append(
                    SourceChunk(
                        meeting_id=c.meeting_id,
                        meeting_title=meeting_map.get(c.meeting_id, f"Meeting #{c.meeting_id}"),
                        speaker=c.speaker,
                        start_time=c.start_time,
                        end_time=c.end_time,
                        text=c.text,
                        score=round(c.score, 4),
                    )
                )
        except Exception as exc:
            logger.warning("[assistant] Admin vector search failed: %s", exc)

        # Build comprehensive Admin Context
        context_parts = [
            f"PLATFORM METRICS:\n- Total Meetings: {total_meetings}\n- Status Breakdown: {json.dumps(status_counts)}\n- Total Users: {total_users}",
            f"REGISTERED USERS:\n{users_list_str}",
            f"MEETINGS IN DATABASE:\n{meetings_list_str if meetings_list_str else 'No meetings currently in database.'}",
            f"RECENT ACTION ITEMS:\n{action_items_str}",
            f"RECENT KEY DECISIONS:\n{key_decisions_str}",
        ]

        if sources:
            transcript_refs = "\n".join([
                f"[Meeting #{s.meeting_id} '{s.meeting_title}' | {s.speaker or 'Speaker'} @ {s.start_time or 0}s]: {s.text}"
                for s in sources
            ])
            context_parts.append(f"RELEVANT MEETING TRANSCRIPT EXCERPTS:\n{transcript_refs}")

        admin_context = "\n\n".join(context_parts)

        answer = self._call_groq(
            system_prompt=_ADMIN_SYSTEM_PROMPT,
            context=admin_context,
            question=question,
        )

        return AssistantResult(
            answer=answer,
            sources=sources,
            scope="admin_global",
            role="admin",
        )

    # ------------------------------------------------------------------
    # Standard User Scoped Handler
    # ------------------------------------------------------------------
    def _handle_user_scoped(
        self,
        db: Session,
        question: str,
        user: User,
    ) -> AssistantResult:
        # Query only this user's meetings
        user_meetings = db.query(Meeting).filter(Meeting.uploaded_by == user.id).order_by(Meeting.created_at.desc()).all()
        user_meeting_ids = [m.id for m in user_meetings]
        total_user_meetings = len(user_meetings)

        status_counts: Dict[str, int] = {}
        for m in user_meetings:
            st = (m.status or "unknown").lower()
            status_counts[st] = status_counts.get(st, 0) + 1

        meetings_list_str = "\n".join([
            f"- Meeting #{m.id}: '{m.title}' | Status: {m.status} | Created: {m.created_at.strftime('%b %d, %Y') if m.created_at else 'N/A'}"
            for m in user_meetings[:25]
        ])

        # Action items from user's meetings
        user_action_items = (
            db.query(ActionItem)
            .filter(ActionItem.meeting_id.in_(user_meeting_ids))
            .order_by(ActionItem.created_at.desc())
            .limit(20)
            .all()
            if user_meeting_ids
            else []
        )
        action_items_str = "\n".join([
            f"- Meeting #{ai.meeting_id}: {ai.task} (Assignee: {ai.assignee or 'Unassigned'}, Status: {ai.status})"
            for ai in user_action_items
        ]) if user_action_items else "No action items recorded in your meetings."

        # Key decisions from user's meetings
        user_decisions = (
            db.query(KeyDecision)
            .filter(KeyDecision.meeting_id.in_(user_meeting_ids))
            .order_by(KeyDecision.created_at.desc())
            .limit(20)
            .all()
            if user_meeting_ids
            else []
        )
        decisions_str = "\n".join([
            f"- Meeting #{kd.meeting_id}: {kd.decision} (Speaker: {kd.speaker or 'General'})"
            for kd in user_decisions
        ]) if user_decisions else "No key decisions recorded in your meetings."

        # Semantic retrieval strictly filtered to user's meetings
        sources: List[SourceChunk] = []
        if user_meeting_ids:
            try:
                chunks = self._retriever.retrieve(db=db, question=question, meeting_id=None)
                meeting_map = {m.id: m.title for m in user_meetings}
                for c in chunks:
                    if c.meeting_id in user_meeting_ids:
                        sources.append(
                            SourceChunk(
                                meeting_id=c.meeting_id,
                                meeting_title=meeting_map.get(c.meeting_id, f"Meeting #{c.meeting_id}"),
                                speaker=c.speaker,
                                start_time=c.start_time,
                                end_time=c.end_time,
                                text=c.text,
                                score=round(c.score, 4),
                            )
                        )
                        if len(sources) >= 5:
                            break
            except Exception as exc:
                logger.warning("[assistant] User vector search failed: %s", exc)

        context_parts = [
            f"USER WORKSPACE METRICS:\n- Authenticated User: {user.full_name} ({user.email})\n- Your Total Meetings: {total_user_meetings}\n- Status Breakdown: {json.dumps(status_counts)}",
            f"YOUR MEETINGS:\n{meetings_list_str if meetings_list_str else 'You have not created any meetings yet.'}",
            f"YOUR ACTION ITEMS:\n{action_items_str}",
            f"YOUR KEY DECISIONS:\n{decisions_str}",
        ]

        if sources:
            transcript_refs = "\n".join([
                f"[Meeting #{s.meeting_id} '{s.meeting_title}' | {s.speaker or 'Speaker'} @ {s.start_time or 0}s]: {s.text}"
                for s in sources
            ])
            context_parts.append(f"RELEVANT EXCERPTS FROM YOUR MEETINGS:\n{transcript_refs}")

        user_context = "\n\n".join(context_parts)

        answer = self._call_groq(
            system_prompt=_USER_SYSTEM_PROMPT,
            context=user_context,
            question=question,
        )

        return AssistantResult(
            answer=answer,
            sources=sources,
            scope="user_scoped",
            role="user",
        )

    # ------------------------------------------------------------------
    # LLM Caller with Fallback
    # ------------------------------------------------------------------
    def _call_groq(self, system_prompt: str, context: str, question: str) -> str:
        """Call Groq API using key manager with multi-key rotation and model fallback."""
        try:
            from backend.services.ai.groq_manager import groq_key_manager

            # Cap context to prevent token limit blowups (preserve budget)
            safe_context = context[:8000] if len(context) > 8000 else context

            user_message = (
                f"LIVE DATABASE CONTEXT:\n"
                f"----------------------\n"
                f"{safe_context}\n"
                f"----------------------\n\n"
                f"USER QUESTION: {question}"
            )

            messages = [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_message},
            ]

            answer = groq_key_manager.create_chat_completion(
                messages=messages,
                model=settings.GROQ_MODEL,
                max_tokens=settings.GROQ_MAX_TOKENS,
                temperature=settings.GROQ_TEMPERATURE,
            )
            return answer or "I was unable to find specific information for your question."

        except Exception as exc:
            logger.error("[assistant] Groq call failed: %s. Using fallback parser.", exc)
            return self._fallback_answer(context, question)

    def _fallback_answer(self, context: str, question: str) -> str:
        """Lightweight deterministic fallback if LLM is unavailable."""
        q_lower = question.lower()
        if "how many meetings" in q_lower or "total meetings" in q_lower:
            for line in context.splitlines():
                if "Total Meetings:" in line or "Your Total Meetings:" in line:
                    return f"Based on live records, you currently have **{line.split(':')[-1].strip()}** meeting(s)."
        return f"Here is the relevant data from your workspace:\n\n{context[:600]}..."
