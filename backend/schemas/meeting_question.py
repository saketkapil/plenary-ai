"""
schemas/meeting_question.py

Pydantic schemas for MeetingQuestion entities.
"""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class MeetingQuestionCreate(BaseModel):
    """Create a Q&A entry for a meeting."""
    meeting_id: int = Field(..., description="Meeting ID this Q&A belongs to")
    question: str = Field(..., description="Question text")
    answer: Optional[str] = Field(None, description="Answer text")


class MeetingQuestionResponse(BaseModel):
    """Response schema for meeting questions."""
    id: int
    meeting_id: int
    question: str
    answer: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
