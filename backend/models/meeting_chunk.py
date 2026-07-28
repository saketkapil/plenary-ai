"""
models/meeting_chunk.py

Text chunks prepared for embedding.
Each meeting is split into many chunks.
No embedding vector column yet — that's a later phase.
"""

import enum

from sqlalchemy import Column, Integer, Text, String, DateTime, Float, ForeignKey, JSON, func
from sqlalchemy.orm import relationship

from backend.database.database import Base


class EmbeddingStatus(str, enum.Enum):
    """Status of the embedding process for a chunk."""
    PENDING   = "pending"
    EMBEDDED  = "embedded"
    COMPLETED = "completed"
    FAILED    = "failed"


class MeetingChunk(Base):
    __tablename__ = "meeting_chunks"

    id = Column(Integer, primary_key=True, index=True)
    meeting_id = Column(Integer, ForeignKey("meetings.id"), nullable=False)
    
    chunk_index = Column(Integer, nullable=False)
    text = Column(Text, nullable=False)
    speaker = Column(String(255), nullable=True)
    start_time = Column(Float, nullable=True)
    end_time = Column(Float, nullable=True)
    chunk_metadata = Column(JSON, nullable=True)
    embedding_status = Column(
        String(50),
        nullable=False,
        server_default=EmbeddingStatus.PENDING.value,
    )
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationship back to Meeting
    meeting = relationship("Meeting", back_populates="meeting_chunks")
