"""
models/meeting_chunk.py

Text chunks extracted from a meeting transcript, used as the atomic unit
for the RAG (Retrieval Augmented Generation) pipeline.

Each chunk stores:
  - A window of transcript text with speaker attribution and timing.
  - A JSON metadata bag for any extra RAG-relevant fields the pipeline
    wants to attach (e.g. topic tags, sentence count).
  - An embedding_status that the Phase 3 embedding worker will cycle
    through: pending → processing → completed | failed.

One Meeting → many MeetingChunks (cascade delete-orphan on the
Meeting side keeps this table clean when a meeting is removed).

Phase 3 Module 1 — database foundation only.
Semantic chunking, vector embeddings, and retrieval are Phase 3 Module 2+.
"""

import enum

from sqlalchemy import (
    Column,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    DateTime,
    func,
)
from sqlalchemy.orm import relationship

from backend.database.database import Base


class EmbeddingStatus(str, enum.Enum):
    """
    Lifecycle of the embedding worker for a single chunk.

    PENDING     — chunk has been written, not yet picked up by the worker.
    PROCESSING  — worker has claimed the chunk; embedding is in-flight.
    COMPLETED   — vector embedding stored successfully.
    FAILED      — embedding attempt failed; see processing_logs for details.

    Stored as plain VARCHAR so no Postgres native ENUM type is needed
    and schema changes are migration-free (matches MeetingStatus pattern).
    """

    PENDING    = "pending"
    PROCESSING = "processing"
    COMPLETED  = "completed"
    FAILED     = "failed"


class MeetingChunk(Base):
    """
    A single text window extracted from a meeting, ready for embedding.

    Attributes
    ----------
    id : int
        Auto-increment primary key.
    meeting_id : int
        FK → meetings.id.  Indexed for fast per-meeting lookups.
    chunk_index : int
        Zero-based position of this chunk inside the meeting's chunk
        sequence.  (meeting_id, chunk_index) is unique together.
    text : str
        The raw transcript text for this window.
    speaker : str | None
        Speaker label from diarization (e.g. "Speaker 1").  Nullable
        because audio-only meetings may lack diarization.
    start_time : float | None
        Start position in the source audio/video (seconds).
    end_time : float | None
        End position in the source audio/video (seconds).
    chunk_metadata : dict | None
        Arbitrary JSON bag for downstream RAG metadata.
        Examples: {"topic": "Q3 budget", "sentence_count": 4}
    embedding_status : str
        Current embedding lifecycle state (see EmbeddingStatus).
    created_at : datetime
        Server-side insertion timestamp.
    """

    __tablename__ = "meeting_chunks"

    # ------------------------------------------------------------------ #
    # Primary key                                                          #
    # ------------------------------------------------------------------ #
    id = Column(Integer, primary_key=True, index=True)

    # ------------------------------------------------------------------ #
    # Foreign key                                                          #
    # ------------------------------------------------------------------ #
    meeting_id = Column(
        Integer,
        ForeignKey("meetings.id", ondelete="CASCADE"),
        nullable=False,
        index=True,  # per-meeting lookups on this column alone
    )

    # ------------------------------------------------------------------ #
    # Chunk content                                                        #
    # ------------------------------------------------------------------ #
    chunk_index = Column(Integer, nullable=False)
    text        = Column(Text,    nullable=False)
    speaker     = Column(String(255), nullable=True)
    start_time  = Column(Float,   nullable=True)  # seconds from start
    end_time    = Column(Float,   nullable=True)  # seconds from start

    # Arbitrary RAG metadata — stored as JSONB-compatible JSON column.
    # SQLAlchemy's JSON type maps to JSONB on PostgreSQL automatically
    # when the dialect supports it; falls back to TEXT otherwise.
    chunk_metadata = Column(JSON, nullable=True)

    # ------------------------------------------------------------------ #
    # Embedding lifecycle                                                  #
    # ------------------------------------------------------------------ #
    embedding_status = Column(
        String(50),
        nullable=False,
        server_default=EmbeddingStatus.PENDING.value,
        index=True,  # worker queries all chunks WHERE embedding_status = 'pending'
    )

    # ------------------------------------------------------------------ #
    # Timestamps                                                           #
    # ------------------------------------------------------------------ #
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # ------------------------------------------------------------------ #
    # Relationship                                                         #
    # ------------------------------------------------------------------ #
    meeting = relationship("Meeting", back_populates="meeting_chunks")

    # ------------------------------------------------------------------ #
    # Composite indexes                                                    #
    # ------------------------------------------------------------------ #
    __table_args__ = (
        # Enforces ordering uniqueness and speeds up "all chunks for a
        # meeting, in order" queries that the RAG pipeline will issue.
        Index(
            "ix_meeting_chunks_meeting_id_chunk_index",
            "meeting_id",
            "chunk_index",
            unique=True,
        ),
        # Lets the embedding worker efficiently claim a batch:
        #   WHERE meeting_id = :mid AND embedding_status = 'pending'
        Index(
            "ix_meeting_chunks_meeting_id_embedding_status",
            "meeting_id",
            "embedding_status",
        ),
    )

    def __repr__(self) -> str:
        return (
            f"<MeetingChunk id={self.id} meeting_id={self.meeting_id} "
            f"chunk_index={self.chunk_index} status={self.embedding_status!r}>"
        )
