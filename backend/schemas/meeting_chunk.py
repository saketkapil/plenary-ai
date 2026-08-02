"""
schemas/meeting_chunk.py

Pydantic schemas for MeetingChunk entities.
"""

from datetime import datetime
from typing import Any, Dict, Optional

from pydantic import BaseModel, ConfigDict, Field

from backend.models.meeting_chunk import EmbeddingStatus


class MeetingChunkCreate(BaseModel):
    """Create a text chunk for a meeting."""
    meeting_id: int = Field(..., description="Meeting ID this chunk belongs to")
    chunk_index: int = Field(..., description="Sequential index of this chunk")
    text: str = Field(..., description="Chunk text content")
    speaker: Optional[str] = Field(None, description="Dominant speaker for the chunk")
    start_time: Optional[float] = Field(None, description="Start time in seconds")
    end_time: Optional[float] = Field(None, description="End time in seconds")
    chunk_metadata: Optional[Dict[str, Any]] = Field(None, description="Additional chunk metadata")
    embedding_status: EmbeddingStatus = Field(
        default=EmbeddingStatus.PENDING,
        description="Embedding processing status"
    )


class MeetingChunkUpdate(BaseModel):
    """Partial update payload for a meeting chunk."""
    chunk_index: Optional[int] = Field(None, description="Sequential index of this chunk")
    text: Optional[str] = Field(None, description="Chunk text content")
    speaker: Optional[str] = Field(None, description="Dominant speaker for the chunk")
    start_time: Optional[float] = Field(None, description="Start time in seconds")
    end_time: Optional[float] = Field(None, description="End time in seconds")
    chunk_metadata: Optional[Dict[str, Any]] = Field(None, description="Additional chunk metadata")
    embedding_status: Optional[EmbeddingStatus] = Field(
        None,
        description="Embedding processing status"
    )


class MeetingChunkResponse(BaseModel):
    """Response schema for meeting chunks."""
    id: int
    meeting_id: int
    chunk_index: int
    text: str
    speaker: Optional[str] = Field(None, description="Dominant speaker for the chunk")
    start_time: Optional[float] = Field(None, description="Start time in seconds")
    end_time: Optional[float] = Field(None, description="End time in seconds")
    embedding_status: EmbeddingStatus
    embedding: Optional[list[float]] = Field(
        None,
        description="384-dimensional semantic embedding vector (from E5-small-v2)"
    )
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
