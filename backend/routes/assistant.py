"""
backend/routes/assistant.py

AI Assistant API — Unified, Role-Aware Conversational Intelligence.

Endpoints:
  POST /assistant/chat  — Natural language database and meeting assistant
"""

from __future__ import annotations

import asyncio
import logging
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.auth.dependencies import get_current_user
from backend.database.database import SessionLocal
from backend.models.user import User
from backend.services.assistant.assistant_service import PlatformAssistantService, AssistantResult

router = APIRouter(prefix="/assistant", tags=["Assistant"])
logger = logging.getLogger(__name__)

_assistant_service: PlatformAssistantService | None = None


def _get_assistant_service() -> PlatformAssistantService:
    global _assistant_service
    if _assistant_service is None:
        _assistant_service = PlatformAssistantService()
    return _assistant_service


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------

class AssistantChatRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000, description="User question or query")
    meeting_id: Optional[int] = Field(None, description="Optional meeting ID to ground within")


class AssistantSourceResponse(BaseModel):
    meeting_id: Optional[int] = None
    meeting_title: Optional[str] = None
    speaker: Optional[str] = None
    start_time: Optional[float] = None
    end_time: Optional[float] = None
    score: Optional[float] = None
    text: str


class AssistantChatResponse(BaseModel):
    answer: str
    sources: List[AssistantSourceResponse] = []
    scope: str
    role: str


# ---------------------------------------------------------------------------
# Query Runner Helper (in worker thread)
# ---------------------------------------------------------------------------

def _run_assistant_query(question: str, user_id: int, meeting_id: Optional[int] = None) -> AssistantResult:
    db: Session = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        svc = _get_assistant_service()
        return svc.answer(db=db, question=question, user=user, meeting_id=meeting_id)
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Main Endpoint
# ---------------------------------------------------------------------------

@router.post(
    "/chat",
    response_model=AssistantChatResponse,
    summary="Ask a question to the AI Assistant",
    description="Role-aware database and meeting intelligence query handler.",
)
async def chat_with_assistant(
    request: AssistantChatRequest,
    current_user: User = Depends(get_current_user),
) -> AssistantChatResponse:
    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(
        None,
        lambda: _run_assistant_query(
            question=request.question,
            user_id=current_user.id,
            meeting_id=request.meeting_id,
        ),
    )

    logger.info(
        "Assistant: user=%d role=%s scope=%s q='%s...' ans_len=%d",
        current_user.id,
        result.role,
        result.scope,
        request.question[:60],
        len(result.answer),
    )

    return AssistantChatResponse(
        answer=result.answer,
        sources=[
            AssistantSourceResponse(
                meeting_id=s.meeting_id,
                meeting_title=s.meeting_title,
                speaker=s.speaker,
                start_time=s.start_time,
                end_time=s.end_time,
                score=s.score,
                text=s.text,
            )
            for s in result.sources
        ],
        scope=result.scope,
        role=result.role,
    )
