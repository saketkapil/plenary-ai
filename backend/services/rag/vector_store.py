"""
backend/services/rag/vector_store.py

Vector Store — Phase 3 Module 5.

Wraps all pgvector operations on the meeting_chunks table.
Uses raw SQL via SQLAlchemy's text() for the similarity search so we can
use pgvector's <=> (cosine distance) operator without registering custom
SQLAlchemy types on every call.

Public API
----------
    vs = VectorStore()

    # Store / update
    vs.upsert_embedding(db, chunk_id, meeting_id, embedding)

    # Search
    results = vs.similarity_search(db, query_embedding, meeting_id, top_k=5)
    results = vs.similarity_search_with_threshold(db, query_embedding, meeting_id,
                                                   threshold=0.5, top_k=5)

    # Admin
    vs.delete_meeting_embeddings(db, meeting_id)
    vs.create_vector_index(db)        # idempotent
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import List, Optional

from sqlalchemy import text
from sqlalchemy.orm import Session

from backend.config import settings

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Result type returned by similarity searches
# ---------------------------------------------------------------------------

@dataclass
class SimilarChunk:
    """A chunk retrieved by vector similarity search."""
    chunk_id:    int
    meeting_id:  int
    chunk_index: int
    text:        str
    speaker:     Optional[str]
    start_time:  Optional[float]
    end_time:    Optional[float]
    score:       float          # cosine similarity [0, 1]  (1 = identical)


# ---------------------------------------------------------------------------
# VectorStore
# ---------------------------------------------------------------------------

class VectorStore:
    """
    Thin wrapper over pgvector operations on the meeting_chunks table.

    All methods accept an open SQLAlchemy Session and do NOT commit —
    the caller owns the transaction.
    """

    # ------------------------------------------------------------------
    # Write
    # ------------------------------------------------------------------

    def upsert_embedding(
        self,
        db: Session,
        chunk_id: int,
        meeting_id: int,
        embedding: List[float],
    ) -> None:
        """
        Insert or update the embedding vector for a single chunk.

        Uses a raw UPDATE rather than an ORM object so we avoid pulling the
        full MeetingChunk row into memory for every chunk in a batch.
        """
        vector_str = "[" + ",".join(f"{v:.8f}" for v in embedding) + "]"
        db.execute(
            text(
                "UPDATE meeting_chunks "
                "SET embedding = CAST(:vec AS vector) "
                "WHERE id = :chunk_id"
            ),
            {"vec": vector_str, "chunk_id": chunk_id},
        )
        logger.debug("upsert_embedding: chunk_id=%d updated", chunk_id)

    def delete_meeting_embeddings(
        self,
        db: Session,
        meeting_id: int,
    ) -> int:
        """
        Null out the embedding column for all chunks belonging to *meeting_id*.

        Returns the number of rows affected.
        """
        result = db.execute(
            text(
                "UPDATE meeting_chunks "
                "SET embedding = NULL "
                "WHERE meeting_id = :meeting_id"
            ),
            {"meeting_id": meeting_id},
        )
        count = result.rowcount
        logger.debug(
            "delete_meeting_embeddings: meeting_id=%d cleared %d embeddings",
            meeting_id, count,
        )
        return count

    # ------------------------------------------------------------------
    # Search
    # ------------------------------------------------------------------

    def similarity_search(
        self,
        db: Session,
        query_embedding: List[float],
        meeting_id: Optional[int] = None,
        top_k: int = 5,
    ) -> List[SimilarChunk]:
        """
        Return the *top_k* most similar chunks to *query_embedding*.

        Parameters
        ----------
        query_embedding : List[float]
            The query vector (must match the column dimension — 384 by default).
        meeting_id : int | None
            When provided, restrict search to chunks from that meeting.
        top_k : int
            Maximum number of results to return.

        Returns
        -------
        List[SimilarChunk]
            Sorted by descending similarity (most similar first).
        """
        return self._search(
            db=db,
            query_embedding=query_embedding,
            meeting_id=meeting_id,
            top_k=top_k,
            min_score=0.0,
        )

    def similarity_search_with_threshold(
        self,
        db: Session,
        query_embedding: List[float],
        meeting_id: Optional[int] = None,
        top_k: int = 5,
        threshold: float = 0.3,
    ) -> List[SimilarChunk]:
        """
        Like similarity_search but only returns chunks whose cosine
        similarity is >= *threshold*.
        """
        return self._search(
            db=db,
            query_embedding=query_embedding,
            meeting_id=meeting_id,
            top_k=top_k,
            min_score=threshold,
        )

    def _search(
        self,
        db: Session,
        query_embedding: List[float],
        meeting_id: Optional[int],
        top_k: int,
        min_score: float,
    ) -> List[SimilarChunk]:
        """Internal search — shared by both public search methods."""
        vector_str = "[" + ",".join(f"{v:.8f}" for v in query_embedding) + "]"

        # cosine distance  =  1 - cosine_similarity
        # so:  similarity  =  1 - (embedding <=> query)
        meeting_filter = "AND meeting_id = :meeting_id" if meeting_id is not None else ""
        min_score_filter = "AND (1 - (embedding <=> CAST(:vec AS vector))) >= :min_score"

        sql = f"""
            SELECT
                id            AS chunk_id,
                meeting_id,
                chunk_index,
                text,
                speaker,
                start_time,
                end_time,
                1 - (embedding <=> CAST(:vec AS vector)) AS score
            FROM meeting_chunks
            WHERE embedding IS NOT NULL
              {meeting_filter}
              {min_score_filter}
            ORDER BY embedding <=> CAST(:vec AS vector)
            LIMIT :top_k
        """

        params: dict = {
            "vec":       vector_str,
            "top_k":     top_k,
            "min_score": min_score,
        }
        if meeting_id is not None:
            params["meeting_id"] = meeting_id

        rows = db.execute(text(sql), params).fetchall()

        results = [
            SimilarChunk(
                chunk_id=row.chunk_id,
                meeting_id=row.meeting_id,
                chunk_index=row.chunk_index,
                text=row.text,
                speaker=row.speaker,
                start_time=row.start_time,
                end_time=row.end_time,
                score=float(row.score),
            )
            for row in rows
        ]

        logger.debug(
            "_search: meeting_id=%s top_k=%d min_score=%.2f → %d results",
            meeting_id, top_k, min_score, len(results),
        )
        return results

    # ------------------------------------------------------------------
    # Admin
    # ------------------------------------------------------------------

    def create_vector_index(self, db: Session) -> None:
        """
        Create the IVFFlat cosine-distance index if it does not exist.

        This is idempotent — safe to call multiple times.
        The alembic migration creates this index automatically; this method
        exists for programmatic / test use.
        """
        db.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_meeting_chunks_embedding_ivfflat "
                "ON meeting_chunks "
                "USING ivfflat (embedding vector_cosine_ops) "
                "WITH (lists = 100)"
            )
        )
        logger.info("Vector index created / verified")
