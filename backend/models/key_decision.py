"""
models/key_decision.py

Key decisions made during meetings.
Each meeting can have many key decisions.
"""

from sqlalchemy import Column, Integer, Text, String, Float, DateTime, ForeignKey, func
from sqlalchemy.orm import relationship

from backend.database.database import Base


class KeyDecision(Base):
    __tablename__ = "key_decisions"

    id = Column(Integer, primary_key=True, index=True)
    meeting_id = Column(Integer, ForeignKey("meetings.id"), nullable=False)
    
    decision = Column(Text, nullable=False)
    confidence = Column(Float, nullable=True)  # Phase 5 Stage 1 gap-fix
    speaker = Column(String(255), nullable=True)
    timestamp = Column(Float, nullable=True)  # position in meeting (seconds)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Soft-delete (FDB-10) — column only, no filtering wired yet.
    # See documentation.md § FDB-10 Proposal before enabling query filtering.
    deleted_at = Column(DateTime(timezone=True), nullable=True, default=None)

    # Relationship back to Meeting
    meeting = relationship("Meeting", back_populates="key_decisions")
