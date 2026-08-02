"""
models/summary.py

AI-generated summaries for meetings.
A meeting can have multiple summaries (e.g., different models, versions).
"""

from sqlalchemy import Column, Integer, Text, String, DateTime, ForeignKey, func
from sqlalchemy.orm import relationship

from backend.database.database import Base


class Summary(Base):
    __tablename__ = "summaries"

    id = Column(Integer, primary_key=True, index=True)
    meeting_id = Column(Integer, ForeignKey("meetings.id"), nullable=False)
    
    summary = Column(Text, nullable=False)
    model_used = Column(String(255), nullable=True)
    generated_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Soft-delete (FDB-10) — column only, no filtering wired yet.
    # See documentation.md § FDB-10 Proposal before enabling query filtering.
    deleted_at = Column(DateTime(timezone=True), nullable=True, default=None)

    # Relationship back to Meeting
    meeting = relationship("Meeting", back_populates="summaries")
