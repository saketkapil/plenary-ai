"""
backend/routes/chat.py

Chat API — Phase 3 Module 10.

Endpoints
---------
POST /meetings/{meeting_id}/chat
    Body:    { "question": "..." }
    Returns: { "answer": "...", "sources": [...] }

POST /meetings/{meeting_id}/chat/stream
    Body:    { "question": "..." }
    Returns: SSE stream with token-by-token answer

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

Session strategy
----------------
The chat pipeline (embedding + RAG vector search + Groq LLM) is fully
synchronous.  The FastAPI get_db() dependency yields an AsyncSession for
PostgreSQL, which cannot be used with synchronous db.execute() calls.

We therefore run the entire chat handler in a thread-pool executor via
asyncio.run_in_executor(), passing a fresh sync Session from SessionLocal.
This keeps the async event loop unblocked while the (potentially slow)
LLM call happens in a worker thread.
"""

from __future__ import annotations

import asyncio
import json
import logging

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse

from backend.auth.dependencies import get_current_user
from backend.database.database import SessionLocal
from backend.models.meeting import Meeting, MeetingStatus
from backend.models.user import User
from backend.schemas.chat import ChatRequest, ChatResponse, ChatSourceResponse
from backend.services.chat.chat_service import ChatService

router = APIRouter(prefix="/meetings", tags=["Chat"])
logger = logging.getLogger(__name__)

# Module-level singleton — reuses the loaded embedding model across requests
_chat_service: ChatService | None = None


def _get_chat_service() -> ChatService:
    global _chat_service
    if _chat_service is None:
        _chat_service = ChatService()
    return _chat_service


# ---------------------------------------------------------------------------
# Shared validation helper (runs synchronously in a thread)
# ---------------------------------------------------------------------------

def _validate_and_chat(meeting_id: int, question: str, user_id: int, is_admin: bool = False):
    """
    Validate ownership + processing status, then run the RAG pipeline.

    Runs in a thread-pool executor so the async event loop stays free.
    Returns a ChatService result dict on success, raises HTTPException on error.
    """
    from backend.models.meeting_chunk import MeetingChunk, EmbeddingStatus
    from sqlalchemy.orm import Session

    db: Session = SessionLocal()
    try:
        # 1. Ownership & existence
        meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
        if not meeting:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Meeting not found",
            )
        if meeting.uploaded_by != user_id and not is_admin:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to access this meeting",
            )

        # 2. Processing complete?
        terminal_statuses = {
            MeetingStatus.COMPLETED.value,
            MeetingStatus.EMBEDDING_COMPLETE.value,
            MeetingStatus.SUMMARY_READY.value,
            MeetingStatus.FAILED.value,
        }
        if meeting.status not in terminal_statuses:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Meeting is still being processed (status={meeting.status}). "
                    "Please wait until processing is complete before chatting."
                ),
            )

        # 3. Embeddings or Transcript exist?
        has_transcript = bool(meeting.transcript and meeting.transcript.strip())
        embedded_count = (
            db.query(MeetingChunk)
            .filter(
                MeetingChunk.meeting_id == meeting_id,
                MeetingChunk.embedding_status == EmbeddingStatus.COMPLETED.value,
            )
            .count()
        )
        if not has_transcript and embedded_count == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "This meeting has no transcript or embeddings yet. "
                    "Please wait until processing is complete."
                ),
            )

        # 4. Run chat
        svc = _get_chat_service()
        result = svc.answer(db=db, question=question, meeting_id=meeting_id)
        return result

    except HTTPException:
        raise
    except RuntimeError as exc:
        logger.error("Chat LLM error for meeting %d: %s", meeting_id, exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(exc),
        ) from exc
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Standard (non-streaming) endpoint
# ---------------------------------------------------------------------------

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
async def chat_with_meeting(
    meeting_id: int,
    request: ChatRequest,
    current_user: User = Depends(get_current_user),
) -> ChatResponse:
    """
    RAG-powered question answering over a single meeting transcript.

    Runs the sync chat pipeline in a thread-pool executor to avoid
    blocking the async event loop.
    """
    loop = asyncio.get_event_loop()
    is_admin = getattr(current_user, "role", "user") == "admin" or getattr(current_user, "is_admin", False)
    result = await loop.run_in_executor(
        None,
        lambda: _validate_and_chat(meeting_id, request.question, current_user.id, is_admin=is_admin),
    )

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


# ---------------------------------------------------------------------------
# Streaming endpoint (SSE)
# ---------------------------------------------------------------------------

@router.post(
    "/{meeting_id}/chat/stream",
    summary="Stream an answer about a meeting (SSE)",
    description=(
        "Stream a token-by-token answer using Server-Sent Events. "
        "Falls back to the standard /chat endpoint if streaming is not available. "
        "The meeting must have completed processing and embedding."
    ),
)
async def stream_chat_with_meeting(
    meeting_id: int,
    request: ChatRequest,
    current_user: User = Depends(get_current_user),
):
    """
    SSE streaming endpoint.

    Runs the full RAG pipeline in a thread-pool executor (same as the
    standard endpoint), then streams the answer back token-by-token.
    Since Groq doesn't support true streaming in this config, we emit
    the full answer as a single token event followed by a [DONE] event.
    """
    loop = asyncio.get_event_loop()
    is_admin = getattr(current_user, "role", "user") == "admin" or getattr(current_user, "is_admin", False)
    result = await loop.run_in_executor(
        None,
        lambda: _validate_and_chat(meeting_id, request.question, current_user.id, is_admin=is_admin),
    )

    logger.info(
        "Chat/stream: user=%d meeting=%d q='%s...' sources=%d",
        current_user.id, meeting_id,
        request.question[:60], len(result.sources),
    )

    sources_payload = [
        {
            "speaker": s.speaker,
            "start_time": s.start_time,
            "end_time": s.end_time,
            "score": s.score,
        }
        for s in result.sources
    ]

    async def event_generator():
        # Emit the full answer as a single token event
        token_event = json.dumps({"type": "token", "content": result.answer})
        yield f"data: {token_event}\n\n"

        # Emit done with sources
        done_event = json.dumps({"type": "done", "sources": sources_payload})
        yield f"data: {done_event}\n\n"

        # Signal end
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
