"""
backend/crud/meeting_chunk.py

Low-level CRUD operations for the meeting_chunks table.

Convention
----------
- Every function receives an explicit SQLAlchemy Session (db).
- Functions commit nothing — the caller decides when to commit.
  (Exception: bulk_insert is done via db.bulk_insert_mappings which
   flushes to the DB but still requires the caller to commit.)
- All public functions are typed and documented.

These are intentionally thin — business logic lives in the repository.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional, Sequence

from sqlalchemy.orm import Session

from backend.models.meeting_chunk import EmbeddingStatus, MeetingChunk
from backend.schemas.meeting_chunk import MeetingChunkCreate, MeetingChunkUpdate

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Create
# ---------------------------------------------------------------------------

def create_chunk(db: Session, chunk_in: MeetingChunkCreate) -> MeetingChunk:
    """
    Insert a single MeetingChunk row and flush (but do NOT commit).

    Parameters
    ----------
    db : Session
    chunk_in : MeetingChunkCreate

    Returns
    -------
    MeetingChunk
        The newly created ORM instance (id is None until the session
        is committed).
    """
    chunk = MeetingChunk(
        meeting_id=chunk_in.meeting_id,
        chunk_index=chunk_in.chunk_index,
        text=chunk_in.text,
        speaker=chunk_in.speaker,
        start_time=chunk_in.start_time,
        end_time=chunk_in.end_time,
        chunk_metadata=chunk_in.chunk_metadata,
        embedding_status=chunk_in.embedding_status.value,
    )
    db.add(chunk)
    db.flush()
    logger.debug(
        "create_chunk: meeting_id=%d chunk_index=%d",
        chunk_in.meeting_id, chunk_in.chunk_index,
    )
    return chunk


def bulk_insert_chunks(
    db: Session,
    meeting_id: int,
    chunk_dicts: Sequence[Dict[str, Any]],
) -> int:
    """
    Insert many chunks in a single round-trip using bulk_insert_mappings.

    Each dict in *chunk_dicts* must contain at minimum:
        chunk_index, text
    Optional keys: speaker, start_time, end_time, chunk_metadata.

    Returns the number of rows inserted.
    """
    if not chunk_dicts:
        return 0

    rows = []
    for d in chunk_dicts:
        rows.append({
            "meeting_id":      meeting_id,
            "chunk_index":     d["chunk_index"],
            "text":            d["text"],
            "speaker":         d.get("speaker"),
            "start_time":      d.get("start_time"),
            "end_time":        d.get("end_time"),
            "chunk_metadata":  d.get("chunk_metadata"),
            "embedding_status": EmbeddingStatus.PENDING.value,
        })

    # Wrap in transaction to ensure atomicity
    try:
        db.bulk_insert_mappings(MeetingChunk, rows)
        db.flush()
        logger.debug(
            "bulk_insert_chunks: meeting_id=%d inserted %d rows",
            meeting_id, len(rows),
        )
        return len(rows)
    except Exception as exc:
        logger.error(
            "bulk_insert_chunks: meeting_id=%d failed with %d rows: %s",
            meeting_id, len(rows), exc,
        )
        db.rollback()
        raise


# ---------------------------------------------------------------------------
# Read
# ---------------------------------------------------------------------------

def get_chunk(db: Session, chunk_id: int) -> Optional[MeetingChunk]:
    """Fetch a single chunk by primary key. Returns None if not found."""
    return db.query(MeetingChunk).filter(MeetingChunk.id == chunk_id).first()


def get_chunks_by_meeting(
    db: Session,
    meeting_id: int,
    *,
    status: Optional[EmbeddingStatus] = None,
    offset: int = 0,
    limit: int = 1000,
) -> List[MeetingChunk]:
    """
    Return all chunks for a meeting, ordered by chunk_index.

    Parameters
    ----------
    status : EmbeddingStatus | None
        When supplied, only chunks with that embedding_status are returned.
        Useful for the embedding worker to claim pending chunks.
    offset, limit : int
        Pagination controls (default: first 1 000 rows).
    """
    q = (
        db.query(MeetingChunk)
        .filter(MeetingChunk.meeting_id == meeting_id)
    )
    if status is not None:
        q = q.filter(MeetingChunk.embedding_status == status.value)
    return (
        q.order_by(MeetingChunk.chunk_index)
        .offset(offset)
        .limit(limit)
        .all()
    )


def get_chunk_count(db: Session, meeting_id: int) -> int:
    """Return the total number of chunks stored for *meeting_id*."""
    return (
        db.query(MeetingChunk)
        .filter(MeetingChunk.meeting_id == meeting_id)
        .count()
    )


# ---------------------------------------------------------------------------
# Update
# ---------------------------------------------------------------------------

def update_chunk(
    db: Session,
    chunk_id: int,
    chunk_in: MeetingChunkUpdate,
) -> Optional[MeetingChunk]:
    """
    Apply a partial update to a single chunk.

    Only fields that are not None in *chunk_in* are written.
    Flushes but does not commit.

    Returns the updated ORM instance, or None if the chunk was not found.
    """
    chunk = get_chunk(db, chunk_id)
    if chunk is None:
        logger.warning("update_chunk: chunk_id=%d not found", chunk_id)
        return None

    update_data = chunk_in.model_dump(exclude_none=True)
    for field_name, value in update_data.items():
        # embedding_status is stored as a plain string value
        if field_name == "embedding_status" and isinstance(value, EmbeddingStatus):
            value = value.value
        setattr(chunk, field_name, value)

    db.flush()
    logger.debug("update_chunk: chunk_id=%d fields=%s", chunk_id, list(update_data))
    return chunk


def update_embedding_status(
    db: Session,
    chunk_id: int,
    status: EmbeddingStatus,
) -> Optional[MeetingChunk]:
    """
    Convenience helper — update only the embedding_status of one chunk.
    Flushes but does not commit.
    """
    chunk = get_chunk(db, chunk_id)
    if chunk is None:
        return None
    chunk.embedding_status = status.value
    db.flush()
    return chunk


def bulk_update_embedding_status(
    db: Session,
    chunk_ids: Sequence[int],
    status: EmbeddingStatus,
) -> int:
    """
    Set embedding_status on multiple chunks in one UPDATE statement.

    Returns the number of rows affected.
    """
    if not chunk_ids:
        return 0
    updated = (
        db.query(MeetingChunk)
        .filter(MeetingChunk.id.in_(chunk_ids))
        .update(
            {"embedding_status": status.value},
            synchronize_session="fetch",
        )
    )
    db.flush()
    logger.debug(
        "bulk_update_embedding_status: %d chunks → %s",
        updated, status.value,
    )
    return updated


# ---------------------------------------------------------------------------
# Delete
# ---------------------------------------------------------------------------

def delete_chunk(db: Session, chunk_id: int) -> bool:
    """
    Delete a single chunk by id.

    Returns True if a row was deleted, False if the chunk was not found.
    Flushes but does not commit.
    """
    chunk = get_chunk(db, chunk_id)
    if chunk is None:
        return False
    db.delete(chunk)
    db.flush()
    logger.debug("delete_chunk: chunk_id=%d deleted", chunk_id)
    return True


def delete_meeting_chunks(db: Session, meeting_id: int) -> int:
    """
    Delete ALL chunks for *meeting_id* in a single DELETE statement.

    Returns the number of rows deleted.
    Flushes but does not commit.
    """
    deleted = (
        db.query(MeetingChunk)
        .filter(MeetingChunk.meeting_id == meeting_id)
        .delete(synchronize_session="fetch")
    )
    db.flush()
    logger.debug(
        "delete_meeting_chunks: meeting_id=%d deleted %d rows",
        meeting_id, deleted,
    )
    return deleted
