"""
schemas/meeting.py

Pydantic schemas for the Meeting CRUD endpoints.

Design rules (Phase 2.1):
  - MeetingCreate / MeetingUpdate  → client-settable fields only (title, description).
    Processing fields are server-controlled and MUST NOT be accepted from clients
    through the general CRUD endpoints.
  - MeetingResponse / MeetingDetailResponse / MeetingUploadResponse / MeetingListResponse
    → expose the full processing lifecycle so UIs can render progress/status.
  - MeetingStatusUpdate  → internal/worker-only schema for status transitions.
    It is NOT wired to any public endpoint here; the AI-worker layer (Phase 2.2+)
    should expose it behind an internal auth mechanism (e.g. a service-account token
    or an internal-only router with a separate prefix).
"""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from backend.models.meeting import MeetingStatus
from backend.schemas.ocr_result import OCRResultResponse


# ---------------------------------------------------------------------------
# Client-facing write schemas
# ---------------------------------------------------------------------------

class MeetingCreate(BaseModel):
    """Payload for POST /meetings — only user-settable fields."""
    title:       str           = Field(..., min_length=1, max_length=255, description="Meeting title")
    description: Optional[str] = Field(None, description="Optional meeting description")


class MeetingUpdate(BaseModel):
    """
    Payload for PUT /meetings/{id}.

    All fields optional — client may patch just the title, just the
    description, or both.  Processing fields are intentionally absent;
    clients cannot drive status transitions through this endpoint.
    """
    title:       Optional[str] = Field(None, min_length=1, max_length=255, description="Meeting title")
    description: Optional[str] = Field(None, description="Meeting description")


# ---------------------------------------------------------------------------
# Internal/worker-only write schema (NOT exposed on any public route)
# ---------------------------------------------------------------------------

class MeetingStatusUpdate(BaseModel):
    """
    Worker-only payload for updating processing lifecycle fields.

    This schema is intentionally NOT used by any public endpoint.
    Phase 2.2 should wire it to an internal route protected by a
    service-account token or an internal-only APIRouter prefix
    (e.g. /internal/meetings/{id}/status).

    Fields the worker may set:
        status                   — required; must be a valid MeetingStatus value
        progress                 — 0-100
        error_message            — set when status == FAILED
        processing_started_at    — set when status transitions to PROCESSING
        processing_completed_at  — set when status reaches a terminal success state
    """
    status:                  MeetingStatus      = Field(..., description="New lifecycle status")
    progress:                Optional[int]       = Field(None, ge=0, le=100, description="Progress 0–100")
    error_message:           Optional[str]       = Field(None, description="Failure reason")
    processing_started_at:   Optional[datetime]  = Field(None, description="When processing began")
    processing_completed_at: Optional[datetime]  = Field(None, description="When processing finished")


# ---------------------------------------------------------------------------
# Response schemas
# ---------------------------------------------------------------------------

class MeetingResponse(BaseModel):
    """
    Standard response for list / create / update endpoints.
    Includes processing lifecycle fields so clients can track progress.
    """
    id:          int
    title:       str
    description: Optional[str] = None
    uploaded_by: int

    # Processing lifecycle
    status:                  MeetingStatus
    progress:                int                = 0
    error_message:           Optional[str]      = None
    processing_started_at:   Optional[datetime] = None
    processing_completed_at: Optional[datetime] = None

    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class MeetingDetailResponse(BaseModel):
    """
    Detailed meeting response — GET /meetings/{id}.
    Adds file metadata and AI pipeline outputs on top of MeetingResponse.
    """
    id:          int
    title:       str
    description: Optional[str] = None
    uploaded_by: int

    # File information
    file_key:  Optional[str] = None
    file_size: Optional[int] = None
    mime_type: Optional[str] = None

    # Processing lifecycle
    status:                  MeetingStatus
    progress:                int                = 0
    error_message:           Optional[str]      = None
    processing_started_at:   Optional[datetime] = None
    processing_completed_at: Optional[datetime] = None

    # AI pipeline outputs
    language:           Optional[str] = None
    duration:           Optional[float] = None
    raw_transcript:     Optional[str] = None
    transcript:         Optional[str] = None
    speaker_transcript: Optional[str] = None
    ocr_results:        Optional[list[OCRResultResponse]] = None

    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class MeetingUploadResponse(BaseModel):
    """Response returned after a successful file upload to a meeting."""
    id:          int
    title:       str
    description: Optional[str] = None
    uploaded_by: int

    file_key:  Optional[str] = None
    file_size: Optional[int] = None
    mime_type: Optional[str] = None

    # Processing lifecycle (status transitions to UPLOADED after upload)
    status:                  MeetingStatus
    progress:                int                = 0
    error_message:           Optional[str]      = None
    processing_started_at:   Optional[datetime] = None
    processing_completed_at: Optional[datetime] = None

    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class MeetingListResponse(BaseModel):
    """Compact response for GET /meetings (list view)."""
    id:        int
    title:     str
    status:    MeetingStatus
    progress:  int           = 0
    file_size: Optional[int] = None
    mime_type: Optional[str] = None
    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class SignedUrlResponse(BaseModel):
    """Response containing a temporary signed download URL."""
    download_url: str = Field(..., description="Temporary signed URL for downloading the file")
    expires_in:   int = Field(..., description="URL expiration time in seconds")


class PipelineResultResponse(BaseModel):
    """
    Response returned by GET /meetings/{id}/result once processing is complete.
    Contains all AI-generated outputs in parsed form.
    """
    meeting_id:         int
    status:             MeetingStatus
    language:           Optional[str]  = None
    duration:           Optional[float] = None
    raw_transcript:     Optional[str]  = None
    transcript:         Optional[str]  = None
    speaker_transcript: Optional[list] = None   # parsed JSON list
    ocr_results:        Optional[list] = None   # parsed JSON list

    model_config = ConfigDict(from_attributes=True)
