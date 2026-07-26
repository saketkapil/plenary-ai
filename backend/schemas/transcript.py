"""
schemas/transcript.py

Pydantic schemas for Transcript entities.
"""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class TranscriptCreate(BaseModel):
    """Create a transcript entry for a meeting."""
    meeting_id: int = Field(..., description="Meeting ID this transcript belongs to")
    speaker: Optional[str] = Field(None, max_length=255, description="Speaker name")
    text: str = Field(..., description="Transcript text")
    start_time: Optional[float] = Field(None, description="Start time in seconds")
    end_time: Optional[float] = Field(None, description="End time in seconds")


class TranscriptResponse(BaseModel):
    """Response schema for transcript entries."""
    id: int
    meeting_id: int
    speaker: Optional[str] = None
    text: str
    start_time: Optional[float] = None
    end_time: Optional[float] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
