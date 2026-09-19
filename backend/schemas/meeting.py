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
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

from backend.models.meeting import MeetingStatus
from backend.schemas.ocr_result import OCRResultResponse


# ---------------------------------------------------------------------------
# Client-facing write schemas
# ---------------------------------------------------------------------------

class MeetingCreate(BaseModel):
    """Payload for POST /meetings — only user-settable fields."""
    title:            str           = Field(..., min_length=1, max_length=255, description="Meeting title")
    description:      Optional[str] = Field(None, description="Optional meeting description")
    # Optional user-provided speaker count hint for the diarization pipeline.
    # Exposed as "Expected speakers" in the UI — users should never see
    # min_speakers / max_speakers terminology.
    expected_speakers: Optional[int] = Field(
        None,
        ge=1,
        le=50,
        description="Expected number of distinct speakers (optional). "
                    "Guides the diarization model; leave blank for automatic detection.",
    )


class MeetingUpdate(BaseModel):
    """
    Payload for PUT /meetings/{id}.

    All fields optional — client may patch just the title, just the
    description, or both.  Processing fields are intentionally absent;
    clients cannot drive status transitions through this endpoint.
    """
    title:            Optional[str] = Field(None, min_length=1, max_length=255, description="Meeting title")
    description:      Optional[str] = Field(None, description="Meeting description")
    expected_speakers: Optional[int] = Field(
        None,
        ge=1,
        le=50,
        description="Expected number of distinct speakers (optional).",
    )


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
    id:               int
    title:            str
    description:      Optional[str] = None
    uploaded_by:      int
    expected_speakers: Optional[int] = None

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
    Adds file metadata on top of MeetingResponse.
    """
    id:               int
    title:            str
    description:      Optional[str] = None
    uploaded_by:      int
    expected_speakers: Optional[int] = None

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

    @model_validator(mode="before")
    @classmethod
    def _resolve_ocr_results(cls, data: Any) -> Any:
        import json
        if isinstance(data, dict):
            raw = data.get("ocr_results")
            if isinstance(raw, str) and raw.strip():
                try:
                    data["ocr_results"] = json.loads(raw)
                except Exception:
                    data["ocr_results"] = []
            return data

        # When reading from ORM object
        if hasattr(data, "ocr_result_rows") and getattr(data, "ocr_result_rows", None):
            rows = getattr(data, "ocr_result_rows")
            if rows and not isinstance(getattr(data, "ocr_results", None), list):
                # Set attribute on object or clone dict
                data_dict = {
                    "id": getattr(data, "id"),
                    "title": getattr(data, "title"),
                    "description": getattr(data, "description", None),
                    "uploaded_by": getattr(data, "uploaded_by"),
                    "expected_speakers": getattr(data, "expected_speakers", None),
                    "file_key": getattr(data, "file_key", None),
                    "file_size": getattr(data, "file_size", None),
                    "mime_type": getattr(data, "mime_type", None),
                    "status": getattr(data, "status"),
                    "progress": getattr(data, "progress", 0),
                    "error_message": getattr(data, "error_message", None),
                    "processing_started_at": getattr(data, "processing_started_at", None),
                    "processing_completed_at": getattr(data, "processing_completed_at", None),
                    "language": getattr(data, "language", None),
                    "duration": getattr(data, "duration", None),
                    "raw_transcript": getattr(data, "raw_transcript", None),
                    "transcript": getattr(data, "transcript", None),
                    "speaker_transcript": getattr(data, "speaker_transcript", None),
                    "ocr_results": rows,
                    "created_at": getattr(data, "created_at"),
                    "updated_at": getattr(data, "updated_at", None),
                }
                return data_dict
        elif hasattr(data, "ocr_results") and isinstance(getattr(data, "ocr_results", None), str):
            raw_str = getattr(data, "ocr_results")
            if raw_str and raw_str.strip():
                try:
                    parsed = json.loads(raw_str)
                    if isinstance(parsed, list):
                        data_dict = {
                            "id": getattr(data, "id"),
                            "title": getattr(data, "title"),
                            "description": getattr(data, "description", None),
                            "uploaded_by": getattr(data, "uploaded_by"),
                            "expected_speakers": getattr(data, "expected_speakers", None),
                            "file_key": getattr(data, "file_key", None),
                            "file_size": getattr(data, "file_size", None),
                            "mime_type": getattr(data, "mime_type", None),
                            "status": getattr(data, "status"),
                            "progress": getattr(data, "progress", 0),
                            "error_message": getattr(data, "error_message", None),
                            "processing_started_at": getattr(data, "processing_started_at", None),
                            "processing_completed_at": getattr(data, "processing_completed_at", None),
                            "language": getattr(data, "language", None),
                            "duration": getattr(data, "duration", None),
                            "raw_transcript": getattr(data, "raw_transcript", None),
                            "transcript": getattr(data, "transcript", None),
                            "speaker_transcript": getattr(data, "speaker_transcript", None),
                            "ocr_results": parsed,
                            "created_at": getattr(data, "created_at"),
                            "updated_at": getattr(data, "updated_at", None),
                        }
                        return data_dict
                except Exception:
                    pass
        return data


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
    """Response containing AI pipeline results for a completed meeting."""
    meeting_id: int
    status: MeetingStatus
    language: Optional[str] = None
    duration: Optional[float] = None
    raw_transcript: Optional[str] = None
    transcript: Optional[str] = None
    speaker_transcript: Optional[list] = None
    ocr_results: Optional[list[OCRResultResponse]] = None

    model_config = ConfigDict(from_attributes=True)
