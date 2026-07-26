"""
schemas/summary.py

Pydantic schemas for Summary entities.
"""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class SummaryCreate(BaseModel):
    """Create a summary for a meeting."""
    meeting_id: int = Field(..., description="Meeting ID this summary belongs to")
    summary: str = Field(..., description="Summary text")
    model_used: Optional[str] = Field(None, max_length=255, description="AI model used for generation")


class SummaryResponse(BaseModel):
    """Response schema for summaries."""
    id: int
    meeting_id: int
    summary: str
    model_used: Optional[str] = None
    generated_at: datetime

    model_config = ConfigDict(from_attributes=True)
