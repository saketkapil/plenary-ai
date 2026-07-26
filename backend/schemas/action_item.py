"""
schemas/action_item.py

Pydantic schemas for ActionItem entities.
"""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from backend.models.action_item import ActionItemStatus


class ActionItemCreate(BaseModel):
    """Create an action item for a meeting."""
    meeting_id: int = Field(..., description="Meeting ID this action item belongs to")
    task: str = Field(..., description="Task description")
    assignee: Optional[str] = Field(None, max_length=255, description="Person assigned to this task")
    deadline: Optional[datetime] = Field(None, description="Task deadline")
    status: ActionItemStatus = Field(
        default=ActionItemStatus.OPEN,
        description="Action item status"
    )


class ActionItemUpdate(BaseModel):
    """Update an action item."""
    task: Optional[str] = Field(None, description="Task description")
    assignee: Optional[str] = Field(None, max_length=255, description="Person assigned to this task")
    deadline: Optional[datetime] = Field(None, description="Task deadline")
    status: Optional[ActionItemStatus] = Field(None, description="Action item status")


class ActionItemResponse(BaseModel):
    """Response schema for action items."""
    id: int
    meeting_id: int
    task: str
    assignee: Optional[str] = None
    deadline: Optional[datetime] = None
    status: ActionItemStatus
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
