"""
schemas/key_decision.py

Pydantic schemas for KeyDecision entities.
"""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class KeyDecisionCreate(BaseModel):
    """Create a key decision for a meeting."""
    meeting_id: int = Field(..., description="Meeting ID this decision belongs to")
    decision: str = Field(..., description="Decision text")
    speaker: Optional[str] = Field(None, max_length=255, description="Speaker who made the decision")
    timestamp: Optional[float] = Field(None, description="Position in meeting (seconds)")


class KeyDecisionResponse(BaseModel):
    """Response schema for key decisions."""
    id: int
    meeting_id: int
    decision: str
    speaker: Optional[str] = None
    timestamp: Optional[float] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
