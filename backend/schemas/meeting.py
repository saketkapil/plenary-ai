"""
schemas/meeting.py

Pydantic schemas for the Meeting CRUD endpoints.
"""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field


class MeetingCreate(BaseModel):
    """Payload for POST /meetings."""
    title: str = Field(..., min_length=1, max_length=255, description="Meeting title")
    description: Optional[str] = Field(None, description="Meeting description")


class MeetingUpdate(BaseModel):
    """
    Payload for PUT /meetings/{id}.
    All fields optional — the client can update just the title,
    just the description, or both.
    """
    title: Optional[str] = Field(None, min_length=1, max_length=255, description="Meeting title")
    description: Optional[str] = Field(None, description="Meeting description")


class MeetingResponse(BaseModel):
    """What we send back for GET/POST meeting endpoints."""
    id: int
    title: str
    description: Optional[str] = None
    uploaded_by: int
    status: str
    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class MeetingDetailResponse(BaseModel):
    """Detailed meeting response including all metadata and processing info."""
    id: int
    title: str
    description: Optional[str] = None
    uploaded_by: int
    
    # File information
    file_key: Optional[str] = None
    file_size: Optional[int] = None
    mime_type: Optional[str] = None
    
    # Processing information
    status: str
    processing_stage: Optional[str] = None
    
    # Extracted audio
    audio_key: Optional[str] = None
    duration: Optional[float] = None
    
    # AI-generated content (future phases)
    transcript_key: Optional[str] = None
    summary_key: Optional[str] = None
    
    # Timestamps
    created_at: datetime
    updated_at: Optional[datetime] = None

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


class MeetingListResponse(BaseModel):
    """Response for listing meetings with pagination."""
    id: int
    title: str
    status: str
    file_size: Optional[int] = None
    mime_type: Optional[str] = None
    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class SignedUrlResponse(BaseModel):
    """Response containing a temporary signed download URL."""
    download_url: str = Field(..., description="Temporary signed URL for downloading the file")
    expires_in: int = Field(..., description="URL expiration time in seconds")
