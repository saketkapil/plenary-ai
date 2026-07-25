"""
models/processing_log.py

Processing logs for tracking meeting processing stages.
Each meeting can have many log entries.
"""

import enum

from sqlalchemy import Column, Integer, Text, String, DateTime, ForeignKey, func
from sqlalchemy.orm import relationship

from backend.database.database import Base


class LogLevel(str, enum.Enum):
    """Log level for processing log entries."""
    INFO = "info"
    WARNING = "warning"
    ERROR = "error"


class ProcessingLog(Base):
    __tablename__ = "processing_logs"

    id = Column(Integer, primary_key=True, index=True)
    meeting_id = Column(Integer, ForeignKey("meetings.id"), nullable=False)
    
    stage = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    log_level = Column(
        String(50),
        nullable=False,
        server_default=LogLevel.INFO.value,
    )
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationship back to Meeting
    meeting = relationship("Meeting", back_populates="processing_logs")
