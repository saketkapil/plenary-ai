"""
models/meeting.py

Defines the `Meeting` table.

Phase 1  — title + description only.
Phase 2  — upload metadata (file_key, file_size, mime_type, status).
Phase 2.1 — full processing lifecycle:
             MeetingStatus enum, progress, error_message,
             processing_started_at, processing_completed_at.
"""

import enum

from sqlalchemy import Column, Integer, String, Text, DateTime, Float, ForeignKey, func
from sqlalchemy.orm import relationship

from backend.database.database import Base


class MeetingStatus(str, enum.Enum):
    """
    Lifecycle states for a meeting.

    Stored as plain VARCHAR strings so no Postgres native ENUM type is needed
    and existing rows are never at risk during migrations.

    Terminal states:
        SUMMARY_READY — happy path end state
        FAILED        — reachable from any non-terminal state
    """
    # Legacy / pre-Phase-2.1 value kept so old rows remain valid
    PENDING = "pending"

    # Phase 2.1 lifecycle
    UPLOADED           = "uploaded"
    QUEUED             = "queued"
    PROCESSING         = "processing"
    TRANSCRIBED        = "transcribed"
    DIARIZED           = "diarized"
    OCR_COMPLETE       = "ocr_complete"
    COMPLETED          = "completed"
    EMBEDDING_COMPLETE = "embedding_complete"
    SUMMARY_READY      = "summary_ready"
    FAILED             = "failed"


class Meeting(Base):
    __tablename__ = "meetings"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)

    # Foreign key linking each meeting to the user who created it.
    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=False)

    # -------- Upload metadata --------
    file_key  = Column(String(1024), nullable=True)
    file_size = Column(Integer,      nullable=True)
    mime_type = Column(String(100),  nullable=True)

    # -------- Processing lifecycle --------
    # Stored as the enum's string .value so the DB column stays VARCHAR(50).
    status = Column(
        String(50),
        nullable=False,
        server_default=MeetingStatus.UPLOADED.value,
    )

    # 0–100 integer progress indicator; 0 until processing begins.
    progress = Column(Integer, nullable=False, default=0, server_default="0")

    # Set only when status transitions to FAILED.
    error_message = Column(Text, nullable=True)

    # Populated when a worker picks up the job (PROCESSING state).
    processing_started_at = Column(DateTime(timezone=True), nullable=True)

    # Populated when the pipeline reaches a terminal success state.
    processing_completed_at = Column(DateTime(timezone=True), nullable=True)

    # -------- AI Processing Results (Phase 2.2 / Phase 3) --------
    # These columns are written by the pipeline after transcription/diarization.
    # They already exist in the DB (added by migration 9909b71f8e18).

    # Detected spoken language, e.g. "en", "fr"
    language = Column(String(10), nullable=True)

    # Duration of the source media in seconds
    duration = Column(Float, nullable=True)

    # Raw unedited Whisper output (full text, no cleaning)
    raw_transcript = Column(Text, nullable=True)

    # Cleaned transcript after merging transcript + diarization
    transcript = Column(Text, nullable=True)

    # Speaker-labelled paragraphs serialised as JSON
    speaker_transcript = Column(Text, nullable=True)

    # -------- Retry tracking (Phase 2 Module 5) --------
    # Number of times this meeting has been manually retried via POST /retry.
    # Does NOT count Celery's automatic internal retries (those are transparent).
    retry_count = Column(Integer, nullable=False, default=0, server_default="0")

    # Timestamp of the most recent manual retry request.
    last_retry_at = Column(DateTime(timezone=True), nullable=True)

    # -------- Timestamps --------
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    # The reverse side of User.meetings — lets you do meeting.owner.full_name
    owner = relationship("User", back_populates="meetings")

    # -------- Phase 2.2: AI storage relationships --------
    # One meeting → many child records (cascade delete on meeting deletion)
    transcripts = relationship(
        "Transcript", back_populates="meeting", cascade="all, delete-orphan"
    )
    ocr_results = relationship(
        "OCRResult", back_populates="meeting", cascade="all, delete-orphan"
    )
    meeting_chunks = relationship(
        "MeetingChunk", back_populates="meeting", cascade="all, delete-orphan"
    )
    summaries = relationship(
        "Summary", back_populates="meeting", cascade="all, delete-orphan"
    )
    action_items = relationship(
        "ActionItem", back_populates="meeting", cascade="all, delete-orphan"
    )
    key_decisions = relationship(
        "KeyDecision", back_populates="meeting", cascade="all, delete-orphan"
    )
    meeting_questions = relationship(
        "MeetingQuestion", back_populates="meeting", cascade="all, delete-orphan"
    )
    processing_logs = relationship(
        "ProcessingLog", back_populates="meeting", cascade="all, delete-orphan"
    )
