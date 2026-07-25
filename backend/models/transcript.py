"""
models/transcript.py

Transcript entries for a meeting — one row per utterance/segment.
Each meeting has many transcript entries.
"""

from sqlalchemy import Column, Integer, String, Text, Float, DateTime, ForeignKey, func
from sqlalchemy.orm import relationship

from backend.database.database import Base


class Transcript(Base):
    __tablename__ = "transcripts"

    id = Column(Integer, primary_key=True, index=True)
    meeting_id = Column(Integer, ForeignKey("meetings.id"), nullable=False)
    
    speaker = Column(String(255), nullable=True)
    text = Column(Text, nullable=False)
    start_time = Column(Float, nullable=True)  # seconds from start
    end_time = Column(Float, nullable=True)    # seconds from start
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationship back to Meeting
    meeting = relationship("Meeting", back_populates="transcripts")
