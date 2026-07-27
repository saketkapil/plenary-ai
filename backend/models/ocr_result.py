"""
models/ocr_result.py

OCR extracted text from video frames.
Each meeting can have many OCR results.
"""

from sqlalchemy import Column, Integer, Text, Float, DateTime, ForeignKey, func
from sqlalchemy.orm import relationship

from backend.database.database import Base


class OCRResult(Base):
    __tablename__ = "ocr_results"

    id = Column(Integer, primary_key=True, index=True)
    meeting_id = Column(Integer, ForeignKey("meetings.id"), nullable=False)
    
    frame_timestamp = Column(Float, nullable=True)  # seconds from start
    text = Column(Text, nullable=True)
    confidence = Column(Float, nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationship back to Meeting
    meeting = relationship("Meeting", back_populates="ocr_results")
