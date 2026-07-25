"""
schemas/processing_log.py

Pydantic schemas for ProcessingLog entities.
"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from backend.models.processing_log import LogLevel


class ProcessingLogCreate(BaseModel):
    """Create a processing log entry for a meeting."""
    meeting_id: int = Field(..., description="Meeting ID this log belongs to")
    stage: str = Field(..., max_length=255, description="Processing stage")
    message: str = Field(..., description="Log message")
    log_level: LogLevel = Field(
        default=LogLevel.INFO,
        description="Log level"
    )


class ProcessingLogResponse(BaseModel):
    """Response schema for processing logs."""
    id: int
    meeting_id: int
    stage: str
    message: str
    log_level: LogLevel
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
