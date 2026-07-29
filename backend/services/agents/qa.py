"""
backend/services/agents/qa.py

Phase 4 — Meeting QA Agent (LangGraph node).

Upgrades over Phase 3 single-shot RAG:
- Multi-turn conversation memory via state["chat_history"].
- Citation support: every answer references specific chunks/timestamps.
- Context expansion: if initial retrieval returns < MIN_CHUNKS results,
  widen the retrieval window (top_k * 2, threshold / 2) and mark
  qa_output.used_expansion = True.
- Preserves conversation history across graph invocations.

Testable in isolation (requires a real DB session for retrieval):
    from backend.services.agents.qa import qa_node
    new_state = qa_node(state, db=db_session)

Or with pre-loaded chunks (no DB needed):
    state["transcript_chunks"] = [...]  # inject chunks directly
    new_state = qa_node(state)
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage

from backend.services.agents._base import build_transcript_context, parse_with_retry
from backend.services.agents.llm import get_agent_llm
from backend.services.agents.prompts.qa import QA_SYSTEM_PROMPT
from backend.services.agents.schemas import AgentError, Citation, QAOutput
from backend.services.agents.state import ChunkContext, MeetingAgentState

logger = logging.getLogger(__name__)

MIN_CHUNKS         = 2    # expand retrieval if fewer chunks retrieved
INITIAL_TOP_K      = 5
EXPANDED_TOP_K     = 12
INITIAL_THRESHOLD  = 0.30
EXPANDED_THRESHOLD = 0.15

_NOT_FOUND = QAOutput(
    answer    = "Information not found in this meeting.",
    citations = [],
    confidence= "not_found",
)


def qa_node(
    state: MeetingAgentState,
    db    = None,   # sqlalchemy Session — optional when chunks pre-loaded
) -> Dict[str, Any]:
    """
    LangGraph node: answer a question with citations and conversation memory.
    Writes state["qa_output"] and appends to state["chat_history"].
    Never raises.
    """
    errors  = list(state.get("errors", []))
    query   = (state.get("user_query") or "").strip()

    if not query:
        logger.warning("QA: no user_query in state")
        return {
            "qa_output":    _NOT_FOUND,
            "chat_history": state.get("chat_history", []),
            "errors":       errors,
        }

    # ── 1. Retrieve relevant chunks ──────────────────────────────────
    chunks, used_expansion = _retrieve_chunks(state, query, db)

    if not chunks:
        logger.info("QA: no chunks retrieved for query='%s...'", query[:60])
        return {
            "qa_output":    _NOT_FOUND,
            "chat_history": _append_turn(
                state.get("chat_history", []), query, _NOT_FOUND.answer
            ),
            "errors": errors,
        }

    # ── 2. Build prompt with conversation history ────────────────────
    context   = build_transcript_context(chunks)
    messages  = _build_messages(
        context      = context,
        query        = query,
        history      = state.get("chat_history", []),
    )

    # ── 3. Call LLM + parse ──────────────────────────────────────────
    output, error = parse_with_retry(
        llm      = get_agent_llm(),
        messages = messages,
        schema   = QAOutput,
        agent    = "qa",
    )

    if error:
        errors.append(error)
        output = _NOT_FOUND
    else:
        output.used_expansion = used_expansion
        # Enrich citations with scores from retrieval if not set by LLM
        output.citations = _enrich_citations(output.citations, chunks)

    logger.info(
        "QA: confidence=%s  citations=%d  expanded=%s",
        output.confidence, len(output.citations), output.used_expansion,
    )

    return {
        "qa_output": output,
        "chat_history": _append_turn(
            state.get("chat_history", []), query, output.answer
        ),
        "errors": errors,
    }


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _retrieve_chunks(
    state: MeetingAgentState,
    query: str,
    db,
) -> tuple[List[ChunkContext], bool]:
    """
    Return (chunks, used_expansion).

    Strategy:
    1. Use pre-loaded state["transcript_chunks"] if available.
    2. Otherwise perform vector retrieval via Phase 3 Retriever.
    3. If result count < MIN_CHUNKS, widen the search window.
    """
    # Fast path: chunks already loaded (e.g., in tests or after pre-fetch)
    preloaded = state.get("transcript_chunks", [])
    if preloaded:
        return preloaded, False

    # No DB available — can't retrieve
    if db is None:
        logger.warning("QA: no transcript_chunks in state and no DB session")
        return [], False

    meeting_id = state.get("meeting_id")
    if not meeting_id:
        return [], False

    try:
        from backend.services.ai.embeddings import EmbeddingService
        from backend.services.rag.vector_store import VectorStore

        embedder = EmbeddingService.from_settings()
        store    = VectorStore()
        q_vec    = embedder.generate_embedding(query)

        results = store.similarity_search_with_threshold(
            db             = db,
            query_embedding= q_vec,
            meeting_id     = meeting_id,
            top_k          = INITIAL_TOP_K,
            threshold      = INITIAL_THRESHOLD,
        )

        used_expansion = False
        if len(results) < MIN_CHUNKS:
            # Widen the search
            results = store.similarity_search_with_threshold(
                db             = db,
                query_embedding= q_vec,
                meeting_id     = meeting_id,
                top_k          = EXPANDED_TOP_K,
                threshold      = EXPANDED_THRESHOLD,
            )
            used_expansion = len(results) > 0
            logger.info(
                "QA: expanded retrieval → %d chunks (threshold=%.2f)",
                len(results), EXPANDED_THRESHOLD,
            )

        chunks: List[ChunkContext] = [
            ChunkContext(
                chunk_id   = r.chunk_id,
                text       = r.text,
                speaker    = r.speaker,
                start_time = r.start_time,
                end_time   = r.end_time,
                score      = r.score,
            )
            for r in results
        ]
        return chunks, used_expansion

    except Exception as exc:
        logger.warning("QA: retrieval failed: %s", exc)
        return [], False


def _build_messages(
    context: str,
    query:   str,
    history: List[Any],
) -> List[Any]:
    """
    Build the message list for the LLM call, including conversation history.
    History is injected between the system prompt and the current user turn.
    """
    msgs: List[Any] = [SystemMessage(content=QA_SYSTEM_PROMPT)]

    # Inject prior turns (alternating HumanMessage / AIMessage)
    for msg in history[-10:]:   # cap at last 10 messages to avoid overflow
        msgs.append(msg)

    # Current turn
    msgs.append(
        HumanMessage(
            content=(
                f"MEETING CONTEXT:\n{context}\n\n"
                f"QUESTION: {query}"
            )
        )
    )
    return msgs


def _append_turn(
    history: List[Any],
    query:   str,
    answer:  str,
) -> List[Any]:
    """Return a new list with the current turn appended."""
    return list(history) + [
        HumanMessage(content=query),
        AIMessage(content=answer),
    ]


def _enrich_citations(
    citations: List[Citation],
    chunks:    List[ChunkContext],
) -> List[Citation]:
    """
    Back-fill missing scores on Citation objects using the retrieval scores
    from the ChunkContext list (matched by chunk_id).
    """
    score_map = {c.get("chunk_id"): c.get("score") for c in chunks}
    for cit in citations:
        if cit.score is None and cit.chunk_id is not None:
            cit.score = score_map.get(cit.chunk_id)
    return citations
