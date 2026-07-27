"""
schemas/meeting_chunk.py

Pydantic schemas for MeetingChunk entities.
"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from backend.models.meeting_chunk import EmbeddingStatus


class MeetingChunkCreate(BaseModel):
    """Create a text chunk for a meeting."""
    meeting_id: int = Field(..., description="Meeting ID this chunk belongs to")
    chunk_index: int = Field(..., description="Sequential index of this chunk")
    text: str = Field(..., description="Chunk text content")
    embedding_status: EmbeddingStatus = Field(
        default=EmbeddingStatus.PENDING,
        description="Embedding processing status"
    )


class MeetingChunkResponse(BaseModel):
    """Response schema for meeting chunks."""
    id: int
    meeting_id: int
    chunk_index: int
    text: str
    embedding_status: EmbeddingStatus
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
