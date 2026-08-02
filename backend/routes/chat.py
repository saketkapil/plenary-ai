"""
backend/routes/chat.py

Chat API — Phase 3 Module 10.

Endpoint
--------
POST /meetings/{meeting_id}/chat
    Body:    { "question": "..." }
    Returns: { "answer": "...", "sources": [...] }

Authentication
--------------
Requires a valid JWT (same get_current_user dependency as all other routes).
The user must own the meeting.

Error responses
---------------
400  Meeting has no embeddings yet (chunks are still PENDING)
403  User does not own the meeting
404  Meeting not found
409  Meeting processing not complete
500  LLM call failed
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.auth.dependencies import get_current_user
from backend.database.database import get_db
from backend.models.meeting import Meeting, MeetingStatus
from backend.models.meeting_chunk import EmbeddingStatus
from backend.models.user import User
from backend.schemas.chat import ChatRequest, ChatResponse, ChatSourceResponse
from backend.services.chat.chat_service import ChatService

router = APIRouter(prefix="/meetings", tags=["Chat"])
logger = logging.getLogger(__name__)

from backend.middleware.rate_limit import limiter

# Module-level singleton — reuses the loaded embedding model across requests
_chat_service: ChatService | None = None


def _get_chat_service() -> ChatService:
    global _chat_service
    if _chat_service is None:
        _chat_service = ChatService()
    return _chat_service


@router.post(
    "/{meeting_id}/chat",
    response_model=ChatResponse,
    status_code=status.HTTP_200_OK,
    summary="Ask a question about a meeting",
    description=(
        "Ask a natural-language question about a specific meeting. "
        "The answer is grounded exclusively in the meeting transcript — "
        "the AI never hallucinates. "
        "The meeting must have completed processing and embedding before "
        "this endpoint is available."
    ),
)
def chat_with_meeting(
    meeting_id: int,
    request: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ChatResponse:
    """
    RAG-powered question answering over a single meeting transcript.

    Flow:
      1. Validate ownership & processing status.
      2. Check that at least one embedding exists.
      3. Delegate to ChatService (embed → retrieve → build context → Groq).
      4. Return answer + source chunks.
    """

    # ── 1. Ownership & existence ──────────────────────────────────────
    meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not meeting:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                            detail="Meeting not found")
    if meeting.uploaded_by != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN,
                            detail="Not authorized to access this meeting")

    # ── 2. Processing complete? ───────────────────────────────────────
    terminal_statuses = {
        MeetingStatus.COMPLETED.value,
        MeetingStatus.EMBEDDING_COMPLETE.value,
        MeetingStatus.SUMMARY_READY.value,
    }
    if meeting.status not in terminal_statuses:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Meeting is still being processed (status={meeting.status}). "
                "Please wait until processing is complete before chatting."
            ),
        )

    # ── 3. Embeddings exist? ──────────────────────────────────────────
    from backend.models.meeting_chunk import MeetingChunk
    embedded_count = (
        db.query(MeetingChunk)
        .filter(
            MeetingChunk.meeting_id == meeting_id,
            MeetingChunk.embedding_status == EmbeddingStatus.COMPLETED.value,
        )
        .count()
    )
    if embedded_count == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "This meeting has no embeddings yet. "
                "Embeddings are generated automatically during processing. "
                "If processing completed but embeddings are missing, "
                "trigger reprocessing via POST /meetings/{id}/reprocess."
            ),
        )

    # ── 4. Run chat ───────────────────────────────────────────────────
    try:
        svc    = _get_chat_service()
        result = svc.answer(db=db, question=request.question, meeting_id=meeting_id)
    except RuntimeError as exc:
        # LLM call failed (e.g. missing API key, Groq outage)
        logger.error(
            "Chat LLM error for meeting %d: %s", meeting_id, exc
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(exc),
        ) from exc

    logger.info(
        "Chat: user=%d meeting=%d q='%s...' sources=%d",
        current_user.id, meeting_id,
        request.question[:60], len(result.sources),
    )

    return ChatResponse(
        answer=result.answer,
        sources=[
            ChatSourceResponse(
                speaker=s.speaker,
                start_time=s.start_time,
                end_time=s.end_time,
                score=s.score,
            )
            for s in result.sources
        ],
    )
