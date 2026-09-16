"""
backend/schemas/processing.py

Pydantic v2 schemas for Phase 2 processing, status, retry, and AI-result
endpoints (Modules 2, 3, and 8 — OpenAPI documentation).

All response schemas use ConfigDict(from_attributes=True) so they can be
constructed directly from SQLAlchemy ORM objects.
"""

from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field

from backend.models.meeting import MeetingStatus
from backend.schemas.action_item import ActionItemResponse
from backend.schemas.key_decision import KeyDecisionResponse
from backend.schemas.meeting_chunk import MeetingChunkResponse
from backend.schemas.meeting_question import MeetingQuestionResponse
from backend.schemas.ocr_result import OCRResultResponse
from backend.schemas.processing_log import ProcessingLogResponse
from backend.schemas.summary import SummaryResponse
from backend.schemas.transcript import TranscriptResponse


# ---------------------------------------------------------------------------
# Module 2 — Processing control endpoints
# ---------------------------------------------------------------------------

class ProcessEnqueueResponse(BaseModel):
    """
    Returned by POST /meetings/{id}/process.

    Confirms the task was enqueued and returns enough information for the
    client to start polling GET /meetings/{id}/status.
    """
    meeting_id: int = Field(..., description="ID of the meeting that was enqueued")
    task_id: str = Field(..., description="Celery task ID — use for direct AsyncResult lookup")
    status: MeetingStatus = Field(..., description="Meeting status after enqueue (QUEUED)")
    message: str = Field(
        default="Meeting processing enqueued",
        description="Human-readable confirmation",
    )

    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "meeting_id": 42,
                "task_id": "3b7e4c12-1234-5678-abcd-ef0123456789",
                "status": "queued",
                "message": "Meeting processing enqueued",
            }
        },
    )


class MeetingStatusResponse(BaseModel):
    """
    Returned by GET /meetings/{id}/status.

    Lightweight polling response — only processing lifecycle fields.
    """
    meeting_id: int = Field(..., description="Meeting ID")
    status: MeetingStatus = Field(..., description="Current processing lifecycle status")
    progress: int = Field(..., ge=0, le=100, description="Progress percentage (0–100)")
    started_at: Optional[datetime] = Field(None, description="When processing started")
    completed_at: Optional[datetime] = Field(None, description="When processing completed")
    error_message: Optional[str] = Field(None, description="Error detail if status is FAILED")
    retry_count: int = Field(0, description="Number of manual retries performed")
    last_retry_at: Optional[datetime] = Field(None, description="Timestamp of last manual retry")
    gpu_worker_active: Optional[bool] = Field(None, description="Whether local GPU worker is active")

    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "meeting_id": 42,
                "status": "processing",
                "progress": 35,
                "started_at": "2026-07-28T10:00:00Z",
                "completed_at": None,
                "error_message": None,
                "retry_count": 0,
                "last_retry_at": None,
            }
        },
    )


class RetryResponse(BaseModel):
    """
    Returned by POST /meetings/{id}/retry.

    Confirms the retry was accepted, shows the incremented retry_count,
    and includes the new Celery task_id.
    """
    meeting_id: int = Field(..., description="Meeting ID")
    task_id: str = Field(..., description="New Celery task ID for this retry attempt")
    status: MeetingStatus = Field(..., description="Status after retry enqueue (QUEUED)")
    retry_count: int = Field(..., description="New retry counter value (incremented)")
    message: str = Field(
        default="Meeting retry enqueued",
        description="Human-readable confirmation",
    )

    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "meeting_id": 42,
                "task_id": "9f1a2b3c-4d5e-6f7a-8b9c-0d1e2f3a4b5c",
                "status": "queued",
                "retry_count": 2,
                "message": "Meeting retry enqueued",
            }
        },
    )


class ProcessingLogsResponse(BaseModel):
    """
    Returned by GET /meetings/{id}/logs.

    Wraps a list of ProcessingLog entries ordered by creation time.
    """
    meeting_id: int = Field(..., description="Meeting ID")
    logs: List[ProcessingLogResponse] = Field(
        default_factory=list,
        description="Processing log entries ordered by timestamp ascending",
    )
    total: int = Field(..., description="Total number of log entries")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "meeting_id": 42,
                "total": 1,
                "logs": [
                    {
                        "id": 1,
                        "meeting_id": 42,
                        "stage": "task_started",
                        "message": "Celery task started (attempt 1/4)",
                        "log_level": "info",
                        "created_at": "2026-07-28T10:00:00Z",
                    }
                ],
            }
        }
    )


# ---------------------------------------------------------------------------
# Module 3 — AI result read endpoints
# ---------------------------------------------------------------------------

class TranscriptListResponse(BaseModel):
    """Returned by GET /meetings/{id}/transcript."""
    meeting_id: int
    segments: List[TranscriptResponse] = Field(default_factory=list)
    total: int

    model_config = ConfigDict(
        json_schema_extra={"example": {"meeting_id": 42, "total": 0, "segments": []}}
    )


class OCRListResponse(BaseModel):
    """Returned by GET /meetings/{id}/ocr."""
    meeting_id: int
    regions: List[OCRResultResponse] = Field(default_factory=list)
    total: int

    model_config = ConfigDict(
        json_schema_extra={"example": {"meeting_id": 42, "total": 0, "regions": []}}
    )


class SummaryListResponse(BaseModel):
    """Returned by GET /meetings/{id}/summary."""
    meeting_id: int
    summaries: List[SummaryResponse] = Field(default_factory=list)
    total: int

    model_config = ConfigDict(
        json_schema_extra={"example": {"meeting_id": 42, "total": 0, "summaries": []}}
    )


class ActionItemsListResponse(BaseModel):
    """Returned by GET /meetings/{id}/action-items."""
    meeting_id: int
    action_items: List[ActionItemResponse] = Field(default_factory=list)
    total: int

    model_config = ConfigDict(
        json_schema_extra={"example": {"meeting_id": 42, "total": 0, "action_items": []}}
    )


class KeyDecisionsListResponse(BaseModel):
    """Returned by GET /meetings/{id}/key-decisions."""
    meeting_id: int
    key_decisions: List[KeyDecisionResponse] = Field(default_factory=list)
    total: int

    model_config = ConfigDict(
        json_schema_extra={"example": {"meeting_id": 42, "total": 0, "key_decisions": []}}
    )


class QuestionsListResponse(BaseModel):
    """Returned by GET /meetings/{id}/questions."""
    meeting_id: int
    questions: List[MeetingQuestionResponse] = Field(default_factory=list)
    total: int

    model_config = ConfigDict(
        json_schema_extra={"example": {"meeting_id": 42, "total": 0, "questions": []}}
    )


class ChunksListResponse(BaseModel):
    """Returned by GET /meetings/{id}/chunks."""
    meeting_id: int
    chunks: List[MeetingChunkResponse] = Field(default_factory=list)
    total: int

    model_config = ConfigDict(
        json_schema_extra={"example": {"meeting_id": 42, "total": 0, "chunks": []}}
    )
