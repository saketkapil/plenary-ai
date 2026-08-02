"""
models/meeting_question.py

Questions and answers about meetings for chatbot Q&A cache.
Each meeting can have many Q&A pairs.
"""

from sqlalchemy import Column, Integer, Text, DateTime, ForeignKey, func
from sqlalchemy.orm import relationship

from backend.database.database import Base


class MeetingQuestion(Base):
    __tablename__ = "meeting_questions"

    id = Column(Integer, primary_key=True, index=True)
    meeting_id = Column(Integer, ForeignKey("meetings.id"), nullable=False)
    
    question = Column(Text, nullable=False)
    answer = Column(Text, nullable=True)
    citations = Column(Text, nullable=True)  # JSON blob — Phase 5 Stage 1 gap-fix
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Soft-delete (FDB-10) — column only, no filtering wired yet.
    # See documentation.md § FDB-10 Proposal before enabling query filtering.
    deleted_at = Column(DateTime(timezone=True), nullable=True, default=None)

    # Relationship back to Meeting
    meeting = relationship("Meeting", back_populates="meeting_questions")
