"""
models/meeting_chunk.py

Text chunks prepared for embedding.
Each meeting is split into many chunks.
Embedding vectors are stored using pgvector extension (vector(384)).

The embedding column is added by migration b1c2d3e4f5a6_add_pgvector_embedding_to_chunks.py.
The ORM model declares it using pgvector.sqlalchemy.Vector(384) to match the DB schema.
"""

import enum

from sqlalchemy import Column, Integer, Text, String, DateTime, Float, ForeignKey, JSON, func
from sqlalchemy.orm import relationship
from pgvector.sqlalchemy import Vector

from backend.database.database import Base


class EmbeddingStatus(str, enum.Enum):
    """Status of the embedding process for a chunk."""
    PENDING   = "pending"
    EMBEDDED  = "embedded"
    COMPLETED = "completed"
    FAILED    = "failed"


class MeetingChunk(Base):
    __tablename__ = "meeting_chunks"

    id = Column(Integer, primary_key=True, index=True)
    meeting_id = Column(Integer, ForeignKey("meetings.id"), nullable=False)
    
    chunk_index = Column(Integer, nullable=False)
    text = Column(Text, nullable=False)
    token_count = Column(Integer, nullable=True)   # Phase 5 Stage 1 gap-fix
    speaker = Column(String(255), nullable=True)
    start_time = Column(Float, nullable=True)
    end_time = Column(Float, nullable=True)
    chunk_metadata = Column(JSON, nullable=True)
    
    # Embedding vector - 384 dimensions matches all-MiniLM-L6-v2 model
    # Column added by migration b1c2d3e4f5a6_add_pgvector_embedding_to_chunks.py
    # Uses pgvector.sqlalchemy.Vector(384) to match the DB column type.
    # The column is nullable so chunks without embeddings can still exist.
    embedding = Column(Vector(384), nullable=True)
    
    embedding_status = Column(
        String(50),
        nullable=False,
        server_default=EmbeddingStatus.PENDING.value,
    )
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Soft-delete (FDB-10) — column only, no filtering wired yet.
    # See documentation.md § FDB-10 Proposal before enabling query filtering.
    deleted_at = Column(DateTime(timezone=True), nullable=True, default=None)

    # Relationship back to Meeting
    meeting = relationship("Meeting", back_populates="meeting_chunks")
