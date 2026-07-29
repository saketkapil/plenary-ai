"""
models/ocr_result.py

OCR extracted text from video frames.
Each meeting can have many OCR results.

engine_used / total_frames_sampled / frames_with_text are audit columns
written only on the FIRST frame row per meeting so the pipeline's
engine metadata is recorded without duplicating it on every frame.
These columns are added by migration 94519013559a_add_phase4_schema_fixes.
"""

from sqlalchemy import Column, Integer, String, Text, Float, DateTime, ForeignKey, func
from sqlalchemy.orm import relationship

from backend.database.database import Base


class OCRResult(Base):
    __tablename__ = "ocr_results"

    id = Column(Integer, primary_key=True, index=True)
    meeting_id = Column(Integer, ForeignKey("meetings.id"), nullable=False)

    frame_timestamp = Column(Float, nullable=True)   # seconds from start
    text = Column(Text, nullable=True)
    confidence = Column(Float, nullable=True)

    # Audit columns (first frame per meeting only)
    engine_used = Column(String(50), nullable=True)
    total_frames_sampled = Column(Integer, nullable=True)
    frames_with_text = Column(Integer, nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationship back to Meeting
    meeting = relationship("Meeting", back_populates="ocr_results")
