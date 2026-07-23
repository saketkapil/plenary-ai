"""
models/meeting.py

Defines the `Meeting` table. Phase 1 keeps this intentionally simple
(title + description only) — file upload, transcripts, and OCR fields
are added in later phases.
"""

from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, func
from sqlalchemy.orm import relationship

from backend.database.database import Base


class Meeting(Base):
    __tablename__ = "meetings"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)

    # Foreign key linking each meeting to the user who created it.
    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=False)

        # -------- Upload metadata --------
    file_key = Column(String(1024), nullable=True)

    file_size = Column(Integer, nullable=True)

    mime_type = Column(String(100), nullable=True)

    status = Column(
        String(50),
        nullable=False,
        server_default="pending"
    )

    created_at = Column(DateTime(timezone=True), server_default=func.now())

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now()
    )
    
    # The reverse side of User.meetings — lets you do meeting.owner.full_name
    owner = relationship("User", back_populates="meetings")
