"""
schemas/ocr_result.py

Pydantic schemas for OCRResult entities.
"""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class OCRResultCreate(BaseModel):
    """Create an OCR result for a meeting."""
    meeting_id: int = Field(..., description="Meeting ID this OCR result belongs to")
    frame_timestamp: Optional[float] = Field(None, description="Frame timestamp in seconds")
    text: Optional[str] = Field(None, description="Extracted text")
    confidence: Optional[float] = Field(None, ge=0.0, le=1.0, description="OCR confidence score")


class OCRResultResponse(BaseModel):
    """Response schema for OCR results."""
    id: int
    meeting_id: int
    frame_timestamp: Optional[float] = None
    text: Optional[str] = None
    confidence: Optional[float] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
