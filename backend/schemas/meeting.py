"""
schemas/meeting.py

Pydantic schemas for the Meeting CRUD endpoints.
"""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class MeetingCreate(BaseModel):
    """Payload for POST /meetings."""
    title: str
    description: Optional[str] = None


class MeetingUpdate(BaseModel):
    """
    Payload for PUT /meetings/{id}.
    All fields optional — the client can update just the title,
    just the description, or both.
    """
    title: Optional[str] = None
    description: Optional[str] = None


class MeetingResponse(BaseModel):
    """What we send back for GET/POST/PUT meeting endpoints."""
    id: int
    title: str
    description: Optional[str] = None
    uploaded_by: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class MeetingUploadResponse(BaseModel):
    """Response returned after a successful meeting file upload."""

    id: int
    title: str
    description: Optional[str] = None

    uploaded_by: int

    file_key: Optional[str] = None
    file_size: Optional[int] = None
    mime_type: Optional[str] = None

    status: str

    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)
