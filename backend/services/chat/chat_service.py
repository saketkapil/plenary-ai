"""
backend/services/chat/chat_service.py

Chat Service — Phase 3 Module 9.

Full RAG chat pipeline:
    Question
      ↓ embed
      ↓ retrieve similar chunks (VectorStore)
      ↓ build context (ContextBuilder)
      ↓ call Groq LLM with grounded prompt
      ↓ return ChatResult (answer + sources)

Prompt rules enforced:
  ✔ Answer ONLY from the meeting context provided.
  ✔ Cite speaker names and timestamps when available.
  ✔ Never hallucinate — if the answer is not in the context, say so.
  ✔ Reply "Information not found in this meeting." when context is empty
    or insufficient.

Public API
----------
    svc    = ChatService()
    result = svc.answer(db, question="...", meeting_id=42)

    result.answer   → str
    result.sources  → List[SourceChunk]
    result.used_rag → bool  (False when context was empty)
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import List, Optional

from sqlalchemy.orm import Session

from backend.config import settings
from backend.services.ai.embeddings import EmbeddingService
from backend.services.rag.context_builder import ContextBuilder
from backend.services.rag.retriever import Retriever
from backend.services.rag.vector_store import SimilarChunk, VectorStore

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Response types
# ---------------------------------------------------------------------------

@dataclass
class SourceChunk:
    """A single context chunk surfaced to the API response."""
    chunk_id:   int
    speaker:    Optional[str]
    start_time: Optional[float]
    end_time:   Optional[float]
    text:       str
    score:      float


@dataclass
class ChatResult:
    """Full result returned by ChatService.answer()."""
    answer:   str
    sources:  List[SourceChunk] = field(default_factory=list)
    used_rag: bool = True          # False when no context was found


# ---------------------------------------------------------------------------
# System prompt
# ---------------------------------------------------------------------------

_SYSTEM_PROMPT = """\
You are Plenary AI, an expert meeting assistant.

Your task is to answer the user's question about a specific meeting transcript.

Rules — follow them strictly:
1. Answer ONLY using information from the MEETING CONTEXT provided below.
2. Always cite the speaker by name when referring to something they said.
3. Include timestamps (e.g. "at 00:12:34") when the context provides them.
4. If the meeting context does not contain enough information to answer,
   respond exactly with: "Information not found in this meeting."
5. Never guess, infer beyond the context, or use outside knowledge.
6. Be concise and precise. Do not repeat the question back.
"""

_NO_CONTEXT_ANSWER = "Information not found in this meeting."

# ---------------------------------------------------------------------------
# ChatService
# ---------------------------------------------------------------------------

class ChatService:
    """
    Orchestrates the full RAG → LLM pipeline for a single question.

    Parameters
    ----------
    retriever : Retriever | None
        Provide a pre-built retriever (useful for testing).
    context_builder : ContextBuilder | None
        Provide a custom builder.
    top_k : int
        Number of chunks to retrieve.
    threshold : float
        Minimum cosine similarity for retrieved chunks.
    """

    def __init__(
        self,
        retriever: Optional[Retriever] = None,
        context_builder: Optional[ContextBuilder] = None,
        top_k: Optional[int] = None,
        threshold: Optional[float] = None,
    ) -> None:
        self._embedder       = EmbeddingService.from_settings()
        self._retriever      = retriever or Retriever(
            embedding_service=self._embedder,
        )
        self._ctx_builder    = context_builder or ContextBuilder()
        self.top_k           = top_k or settings.VECTOR_SEARCH_TOP_K
        self.threshold       = threshold if threshold is not None \
                               else settings.VECTOR_SEARCH_MIN_SCORE

    # ------------------------------------------------------------------
    # Public entry point
    # ------------------------------------------------------------------

    def answer(
        self,
        db: Session,
        question: str,
        meeting_id: int,
    ) -> ChatResult:
        """
        Answer *question* using transcript chunks from *meeting_id*.

        Parameters
        ----------
        db : Session
            Active SQLAlchemy session (from get_db dependency).
        question : str
            The user's natural-language question.
        meeting_id : int
            Restrict retrieval to this meeting.

        Returns
        -------
        ChatResult
        """
        if not question.strip():
            return ChatResult(
                answer=_NO_CONTEXT_ANSWER,
                sources=[],
                used_rag=False,
            )

        # 1. Retrieve relevant chunks
        try:
            similar_chunks = self._retriever.retrieve_by_meeting(
                db=db,
                question=question,
                meeting_id=meeting_id,
                top_k=self.top_k,
                threshold=self.threshold,
            )
        except Exception as exc:
            logger.warning("[chat] Retrieval failed: %s. Falling back to plain transcript.", exc)
            similar_chunks = []

        context_text = ""
        sources = []
        used_rag = True

        if similar_chunks:
            # 2. Build context string using retriever chunks
            built = self._ctx_builder.build_with_metadata(similar_chunks)
            context_text = built.context_text
            sources = [
                SourceChunk(
                    chunk_id=c.chunk_id,
                    speaker=c.speaker,
                    start_time=c.start_time,
                    end_time=c.end_time,
                    text=c.text,
                    score=round(c.score, 4),
                )
                for c in built.included_chunks
            ]
        else:
            # Fallback: Retrieve entire transcript as context
            from backend.models.meeting import Meeting
            meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
            if meeting and meeting.transcript:
                context_text = f"Full Transcript:\n{meeting.transcript}"
                # Limit size to fit safely within token context
                if len(context_text) > 12000:
                    context_text = context_text[:12000] + "\n...[truncated]..."
                used_rag = False
                
                # Fetch first few transcript turns to populate citation helpers
                from backend.models.transcript import Transcript
                transcripts_list = db.query(Transcript).filter(Transcript.meeting_id == meeting_id).all()
                for idx, t in enumerate(transcripts_list[:5]):
                    sources.append(SourceChunk(
                        chunk_id=t.id,
                        speaker=t.speaker,
                        start_time=t.start_time,
                        end_time=t.end_time,
                        text=t.text[:120] + ("..." if len(t.text) > 120 else ""),
                        score=1.0
                    ))

        if not context_text.strip():
            logger.info(
                "ChatService: no context found for meeting_id=%d q='%s...'",
                meeting_id, question[:60],
            )
            return ChatResult(
                answer=_NO_CONTEXT_ANSWER,
                sources=[],
                used_rag=False,
            )

        # 3. Call Groq
        answer_text = self._call_groq(
            question=question,
            context=context_text,
        )

        logger.info(
            "ChatService: meeting_id=%d q='%s...' → %d sources, answer_len=%d (used_rag=%s)",
            meeting_id, question[:60], len(sources), len(answer_text), used_rag,
        )

        return ChatResult(
            answer=answer_text,
            sources=sources,
            used_rag=used_rag,
        )

    # ------------------------------------------------------------------
    # Groq call
    # ------------------------------------------------------------------

    def _call_groq(self, question: str, context: str) -> str:
        """
        Send the grounded prompt to Groq and return the answer text.

        Raises a plain RuntimeError on API failure so the route handler
        can convert it to an appropriate HTTP error.
        """
        if not settings.GROQ_API_KEY:
            raise RuntimeError(
                "GROQ_API_KEY is not set. "
                "Add it to your .env file to enable chat."
            )

        try:
            from groq import Groq  # type: ignore

            client = Groq(api_key=settings.GROQ_API_KEY)

            user_message = (
                f"MEETING CONTEXT:\n"
                f"----------------\n"
                f"{context}\n"
                f"----------------\n\n"
                f"QUESTION: {question}"
            )

            response = client.chat.completions.create(
                model=settings.GROQ_MODEL,
                messages=[
                    {"role": "system", "content": _SYSTEM_PROMPT},
                    {"role": "user",   "content": user_message},
                ],
                max_tokens=settings.GROQ_MAX_TOKENS,
                temperature=settings.GROQ_TEMPERATURE,
            )

            answer = response.choices[0].message.content or _NO_CONTEXT_ANSWER
            return answer.strip()

        except Exception as exc:
            logger.error("Groq API call failed: %s", exc)
            raise RuntimeError(f"LLM call failed: {exc}") from exc
