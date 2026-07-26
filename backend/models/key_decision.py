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
    speaker = Column(String(255), nullable=True)
    timestamp = Column(Float, nullable=True)  # position in meeting (seconds)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationship back to Meeting
    meeting = relationship("Meeting", back_populates="key_decisions")
