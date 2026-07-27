"""
backend/schemas/chat.py

Pydantic schemas for the chat endpoint — Phase 3 Module 10.
"""

from __future__ import annotations

from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class ChatRequest(BaseModel):
    """POST /meetings/{meeting_id}/chat — request body."""
    question: str = Field(
        ...,
        min_length=1,
        max_length=2000,
        description="Natural-language question about the meeting",
    )


class ChatSourceResponse(BaseModel):
    """A single transcript chunk that was used to answer the question."""
    speaker:    Optional[str]   = Field(None, description="Speaker label")
    start_time: Optional[float] = Field(None, description="Start offset in seconds")
    end_time:   Optional[float] = Field(None, description="End offset in seconds")
    score:      float           = Field(..., description="Cosine similarity score [0-1]")

    model_config = ConfigDict(from_attributes=True)


class ChatResponse(BaseModel):
    """POST /meetings/{meeting_id}/chat — response body."""
    answer:  str                    = Field(..., description="LLM-generated answer")
    sources: List[ChatSourceResponse] = Field(
        default_factory=list,
        description="Transcript chunks used to generate the answer",
    )
