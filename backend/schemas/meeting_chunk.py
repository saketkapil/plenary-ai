"""
backend/schemas/meeting_chunk.py

Pydantic schemas for MeetingChunk entities — Phase 3 Module 3.

Design conventions (matches the rest of the project):
  - *Create  schemas carry only the fields that callers supply.
  - *Update  schemas are fully optional — patch only what changes.
  - *Response schemas mirror the ORM model and use
      model_config = ConfigDict(from_attributes=True)
    so they can be constructed directly from a SQLAlchemy row.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field

from backend.models.meeting_chunk import EmbeddingStatus


# ---------------------------------------------------------------------------
# Write schemas
# ---------------------------------------------------------------------------

class MeetingChunkCreate(BaseModel):
    """
    Payload for creating a single MeetingChunk row.

    Used internally by the CRUD layer; callers (the pipeline) typically
    pass a list of these via MeetingChunkRepository.bulk_insert_chunks().
    """

    meeting_id:     int            = Field(..., description="FK → meetings.id")
    chunk_index:    int            = Field(..., ge=0, description="Zero-based position in meeting")
    text:           str            = Field(..., min_length=1, description="Chunk transcript text")
    speaker:        Optional[str]  = Field(None, max_length=255, description="Dominant speaker label")
    start_time:     Optional[float] = Field(None, ge=0.0, description="Start offset in seconds")
    end_time:       Optional[float] = Field(None, ge=0.0, description="End offset in seconds")
    chunk_metadata: Optional[Dict[str, Any]] = Field(
        None, description="Arbitrary RAG metadata (word_count, sentence_count, …)"
    )
    embedding_status: EmbeddingStatus = Field(
        default=EmbeddingStatus.PENDING,
        description="Embedding lifecycle state",
    )


class MeetingChunkUpdate(BaseModel):
    """
    Payload for updating a MeetingChunk row.

    All fields are optional — only supplied fields are changed.
    Used primarily by the embedding worker to update embedding_status.
    """

    text:             Optional[str]             = Field(None, min_length=1)
    speaker:          Optional[str]             = Field(None, max_length=255)
    start_time:       Optional[float]           = Field(None, ge=0.0)
    end_time:         Optional[float]           = Field(None, ge=0.0)
    chunk_metadata:   Optional[Dict[str, Any]]  = None
    embedding_status: Optional[EmbeddingStatus] = None


# ---------------------------------------------------------------------------
# Response schemas
# ---------------------------------------------------------------------------

class MeetingChunkResponse(BaseModel):
    """
    Full response schema for a single MeetingChunk.

    Returned by the CRUD / repository layer.  Compatible with
    model_validate(orm_obj) thanks to from_attributes=True.
    """

    id:               int
    meeting_id:       int
    chunk_index:      int
    text:             str
    speaker:          Optional[str]             = None
    start_time:       Optional[float]           = None
    end_time:         Optional[float]           = None
    chunk_metadata:   Optional[Dict[str, Any]]  = None
    embedding_status: EmbeddingStatus
    created_at:       datetime

    model_config = ConfigDict(from_attributes=True)


class MeetingChunkListResponse(BaseModel):
    """Thin wrapper used when returning all chunks for a meeting."""

    meeting_id: int
    total:      int
    chunks:     List[MeetingChunkResponse]
