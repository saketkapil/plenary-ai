"""
backend/repositories/meeting_chunk_repository.py

Repository layer for MeetingChunk persistence — Phase 3 Module 3b.

Responsibilities
----------------
- Wrap CRUD calls in session management (open → commit/rollback → close).
- Expose a clean domain-oriented API to callers (pipeline, embedding worker).
- The pipeline creates its OWN session (SessionLocal()) so this repository
  accepts an OPTIONAL session: when provided it re-uses it (no commit/close);
  when omitted it manages its own session lifecycle.

This dual-mode design lets the pipeline pass its already-open session so
all inserts happen in the same transaction as the rest of the pipeline's
DB writes.
"""

from __future__ import annotations

import logging
from contextlib import contextmanager
from typing import Any, Dict, Generator, List, Optional, Sequence

from sqlalchemy.orm import Session

from backend.crud import meeting_chunk as crud
from backend.database.database import SessionLocal
from backend.models.meeting_chunk import EmbeddingStatus, MeetingChunk
from backend.schemas.meeting_chunk import MeetingChunkCreate, MeetingChunkUpdate
from backend.services.ai.chunking import ChunkRecord

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Session helper
# ---------------------------------------------------------------------------

@contextmanager
def _managed_session(
    external: Optional[Session],
) -> Generator[Session, None, None]:
    """
    Yield *external* as-is (caller owns lifecycle), or open and close a
    new session if *external* is None.

    When opening a new session, commits on success and rolls back on error.
    """
    if external is not None:
        yield external          # caller manages commit/rollback/close
        return

    db = SessionLocal()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Repository class
# ---------------------------------------------------------------------------

class MeetingChunkRepository:
    """
    Domain-level persistence service for MeetingChunk.

    All methods accept an optional *db* parameter:
      - Pass the pipeline's open session so chunks are part of the same
        transaction.
      - Omit it (or pass None) to have the repository manage its own session.
    """

    # ------------------------------------------------------------------
    # Write operations
    # ------------------------------------------------------------------

    def save_chunks(
        self,
        meeting_id: int,
        chunk_records: Sequence[ChunkRecord],
        db: Optional[Session] = None,
    ) -> int:
        """
        Persist a list of ChunkRecord objects produced by SemanticChunker.

        Deletes any pre-existing chunks for the meeting first (idempotent
        re-processing support), then bulk-inserts all records.

        Parameters
        ----------
        meeting_id : int
        chunk_records : sequence of ChunkRecord
        db : Session | None
            Optional external session.

        Returns
        -------
        int  — number of rows inserted.
        """
        if not chunk_records:
            logger.info(
                "save_chunks: no chunks to save for meeting_id=%d", meeting_id
            )
            return 0

        dicts = [r.to_dict() for r in chunk_records]

        with _managed_session(db) as session:
            # Wipe previous chunks so reprocessing is idempotent
            deleted = crud.delete_meeting_chunks(session, meeting_id)
            if deleted:
                logger.info(
                    "save_chunks: cleared %d stale chunks for meeting_id=%d",
                    deleted, meeting_id,
                )

            inserted = crud.bulk_insert_chunks(session, meeting_id, dicts)
            logger.info(
                "save_chunks: inserted %d chunks for meeting_id=%d",
                inserted, meeting_id,
            )
            return inserted

    def bulk_insert_chunks(
        self,
        meeting_id: int,
        chunk_dicts: Sequence[Dict[str, Any]],
        db: Optional[Session] = None,
    ) -> int:
        """
        Low-level bulk insert from raw dicts (bypasses ChunkRecord).

        Useful when chunk data comes from a source other than
        SemanticChunker (e.g. tests or scripts).
        """
        with _managed_session(db) as session:
            return crud.bulk_insert_chunks(session, meeting_id, chunk_dicts)

    # ------------------------------------------------------------------
    # Read operations
    # ------------------------------------------------------------------

    def get_meeting_chunks(
        self,
        meeting_id: int,
        *,
        status: Optional[EmbeddingStatus] = None,
        db: Optional[Session] = None,
    ) -> List[MeetingChunk]:
        """
        Return ordered chunks for a meeting, optionally filtered by
        embedding_status.
        """
        with _managed_session(db) as session:
            return crud.get_chunks_by_meeting(session, meeting_id, status=status)

    def get_pending_chunks(
        self,
        meeting_id: int,
        db: Optional[Session] = None,
    ) -> List[MeetingChunk]:
        """Shortcut — return only PENDING chunks for the embedding worker."""
        return self.get_meeting_chunks(
            meeting_id, status=EmbeddingStatus.PENDING, db=db
        )

    def get_chunk(
        self,
        chunk_id: int,
        db: Optional[Session] = None,
    ) -> Optional[MeetingChunk]:
        """Return a single chunk by primary key."""
        with _managed_session(db) as session:
            return crud.get_chunk(session, chunk_id)

    def get_chunk_count(
        self,
        meeting_id: int,
        db: Optional[Session] = None,
    ) -> int:
        """Return the total number of chunks for a meeting."""
        with _managed_session(db) as session:
            return crud.get_chunk_count(session, meeting_id)

    # ------------------------------------------------------------------
    # Update operations
    # ------------------------------------------------------------------

    def update_embedding_status(
        self,
        chunk_id: int,
        status: EmbeddingStatus,
        db: Optional[Session] = None,
    ) -> Optional[MeetingChunk]:
        """Update the embedding_status of a single chunk and commit."""
        with _managed_session(db) as session:
            return crud.update_embedding_status(session, chunk_id, status)

    def bulk_update_embedding_status(
        self,
        chunk_ids: Sequence[int],
        status: EmbeddingStatus,
        db: Optional[Session] = None,
    ) -> int:
        """Update embedding_status for multiple chunks in one statement."""
        with _managed_session(db) as session:
            return crud.bulk_update_embedding_status(session, chunk_ids, status)

    def update_chunk(
        self,
        chunk_id: int,
        chunk_in: MeetingChunkUpdate,
        db: Optional[Session] = None,
    ) -> Optional[MeetingChunk]:
        """Apply a partial update to a single chunk."""
        with _managed_session(db) as session:
            return crud.update_chunk(session, chunk_id, chunk_in)

    # ------------------------------------------------------------------
    # Delete operations
    # ------------------------------------------------------------------

    def delete_chunks(
        self,
        meeting_id: int,
        db: Optional[Session] = None,
    ) -> int:
        """Delete all chunks for a meeting and commit."""
        with _managed_session(db) as session:
            return crud.delete_meeting_chunks(session, meeting_id)

    def delete_chunk(
        self,
        chunk_id: int,
        db: Optional[Session] = None,
    ) -> bool:
        """Delete a single chunk by id."""
        with _managed_session(db) as session:
            return crud.delete_chunk(session, chunk_id)


# ---------------------------------------------------------------------------
# Module-level singleton (matches the pattern used by other services)
# ---------------------------------------------------------------------------
chunk_repository = MeetingChunkRepository()
