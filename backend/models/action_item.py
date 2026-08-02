"""
models/action_item.py

Action items extracted from meetings.
Each meeting can have many action items.
"""

import enum

from sqlalchemy import Column, Integer, Text, String, DateTime, ForeignKey, func
from sqlalchemy.orm import relationship

from backend.database.database import Base


class ActionItemStatus(str, enum.Enum):
    """Status of an action item."""
    OPEN = "open"
    IN_PROGRESS = "in_progress"
    DONE = "done"


class ActionItem(Base):
    __tablename__ = "action_items"

    id = Column(Integer, primary_key=True, index=True)
    meeting_id = Column(Integer, ForeignKey("meetings.id"), nullable=False)
    
    task = Column(Text, nullable=False)
    assignee = Column(String(255), nullable=True)
    deadline = Column(DateTime(timezone=True), nullable=True)
    status = Column(
        String(50),
        nullable=False,
        server_default=ActionItemStatus.OPEN.value,
    )
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Soft-delete (FDB-10) — column only, no filtering wired yet.
    # See documentation.md § FDB-10 Proposal before enabling query filtering.
    deleted_at = Column(DateTime(timezone=True), nullable=True, default=None)

    # Relationship back to Meeting
    meeting = relationship("Meeting", back_populates="action_items")
