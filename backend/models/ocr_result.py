"""
models/ocr_result.py

OCR extracted text from video frames.
Each meeting can have many OCR results.

engine_used / total_frames_sampled / frames_with_text are audit-metadata
fields written by MeetingProcessingPipeline._stage_persist() on the first
OCR row per meeting (idx == 0).  They are NULL for rows written through
ProcessingService (which uses only the AIInterface OCRResult fields).

Migration: f1e2d3c4b5a6_add_ocr_engine_metadata_columns.py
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

    # Audit-metadata written by MeetingProcessingPipeline (first row per meeting only)
    engine_used = Column(String(50), nullable=True)
    total_frames_sampled = Column(Integer, nullable=True)
    frames_with_text = Column(Integer, nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationship back to Meeting
    meeting = relationship("Meeting", back_populates="ocr_results")
