"""
models/ocr_result.py

OCR extracted text from video frames.
Each meeting can have many OCR results.

Stores both frame-level data AND service-level metadata for audit trail.
"""

from sqlalchemy import Column, Integer, String, Text, Float, DateTime, ForeignKey, func
from sqlalchemy.orm import relationship

from backend.database.database import Base


class OCRResult(Base):
    __tablename__ = "ocr_results"

    id = Column(Integer, primary_key=True, index=True)
    meeting_id = Column(Integer, ForeignKey("meetings.id", ondelete="CASCADE"), nullable=False, index=True)
    
    # Frame-level data (per OCR detection)
    frame_timestamp = Column(Float, nullable=True)  # seconds from start
    text = Column(Text, nullable=True)
    confidence = Column(Float, nullable=True, default=0.0)
    
    # Service-level metadata (captured once per meeting's OCR batch, stored redundantly
    # on first frame for audit trail and schema normalization)
    engine_used = Column(String(50), nullable=True)  # 'easyocr', 'paddleocr', 'tesseract', 'none'
    total_frames_sampled = Column(Integer, nullable=True)  # frames examined for entire meeting
    frames_with_text = Column(Integer, nullable=True)  # frames yielding text for entire meeting
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationship back to Meeting
    meeting = relationship("Meeting", back_populates="ocr_results")
