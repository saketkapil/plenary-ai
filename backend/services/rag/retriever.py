"""
backend/services/rag/retriever.py

Retriever — Phase 3 Module 7.

Orchestrates: embed question → vector similarity search → return ranked chunks.

Public API
----------
    retriever = Retriever()

    chunks = retriever.retrieve(db, question, meeting_id)
    chunks = retriever.retrieve_top_k(db, question, meeting_id, top_k=10)
    chunks = retriever.retrieve_with_threshold(db, question, meeting_id,
                                               threshold=0.4)
    chunks = retriever.retrieve_by_meeting(db, question, meeting_id)
"""

from __future__ import annotations

import logging
from typing import List, Optional

from sqlalchemy.orm import Session

from backend.config import settings
from backend.services.ai.embeddings import EmbeddingService
from backend.services.rag.vector_store import SimilarChunk, VectorStore

logger = logging.getLogger(__name__)


class Retriever:
    """
    High-level retriever that embeds a question and returns similar chunks.

    Parameters
    ----------
    embedding_service : EmbeddingService | None
        Provide an existing service to share its loaded model.
        When None, a new EmbeddingService is created from settings.
    vector_store : VectorStore | None
        Provide a custom store (useful for testing).
    default_top_k : int
        Default number of results when *top_k* is not specified.
    default_threshold : float
        Default minimum similarity score.
    """

    def __init__(
        self,
        embedding_service: Optional[EmbeddingService] = None,
        vector_store: Optional[VectorStore] = None,
        default_top_k: int = 5,
        default_threshold: float = 0.3,
    ) -> None:
        self._embedder    = embedding_service or EmbeddingService.from_settings()
        self._store       = vector_store or VectorStore()
        self.default_top_k       = default_top_k
        self.default_threshold   = default_threshold

    # ------------------------------------------------------------------
    # Public methods
    # ------------------------------------------------------------------

    def retrieve(
        self,
        db: Session,
        question: str,
        meeting_id: Optional[int] = None,
    ) -> List[SimilarChunk]:
        """
        Retrieve the most relevant chunks for *question*.

        Uses default_top_k and default_threshold from settings.
        """
        return self._run(
            db=db,
            question=question,
            meeting_id=meeting_id,
            top_k=self.default_top_k,
            threshold=self.default_threshold,
        )

    def retrieve_top_k(
        self,
        db: Session,
        question: str,
        meeting_id: Optional[int] = None,
        top_k: int = 5,
    ) -> List[SimilarChunk]:
        """Retrieve *top_k* most similar chunks regardless of score."""
        return self._run(
            db=db,
            question=question,
            meeting_id=meeting_id,
            top_k=top_k,
            threshold=0.0,
        )

    def retrieve_with_threshold(
        self,
        db: Session,
        question: str,
        meeting_id: Optional[int] = None,
        threshold: float = 0.3,
        top_k: int = 5,
    ) -> List[SimilarChunk]:
        """Retrieve chunks whose similarity score >= *threshold*."""
        return self._run(
            db=db,
            question=question,
            meeting_id=meeting_id,
            top_k=top_k,
            threshold=threshold,
        )

    def retrieve_by_meeting(
        self,
        db: Session,
        question: str,
        meeting_id: int,
        top_k: Optional[int] = None,
        threshold: Optional[float] = None,
    ) -> List[SimilarChunk]:
        """
        Retrieve chunks scoped to a specific meeting.
        Convenience wrapper that makes meeting_id required.
        """
        return self._run(
            db=db,
            question=question,
            meeting_id=meeting_id,
            top_k=top_k or self.default_top_k,
            threshold=threshold if threshold is not None else self.default_threshold,
        )

    # ------------------------------------------------------------------
    # Internal
    # ------------------------------------------------------------------

    def _run(
        self,
        db: Session,
        question: str,
        meeting_id: Optional[int],
        top_k: int,
        threshold: float,
    ) -> List[SimilarChunk]:
        if not question.strip():
            logger.warning("Retriever received empty question")
            return []

        logger.debug(
            "Retriever: embedding question (meeting_id=%s, top_k=%d, threshold=%.2f)",
            meeting_id, top_k, threshold,
        )

        # Embed the question
        q_vector = self._embedder.generate_embedding(question)

        # Search
        results = self._store.similarity_search_with_threshold(
            db=db,
            query_embedding=q_vector,
            meeting_id=meeting_id,
            top_k=top_k,
            threshold=threshold,
        )

        logger.info(
            "Retriever: question='%s...' meeting_id=%s → %d chunks returned",
            question[:60], meeting_id, len(results),
        )
        return results
