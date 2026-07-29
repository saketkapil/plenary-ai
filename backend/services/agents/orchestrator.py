"""
backend/services/agents/orchestrator.py

Phase 4 — Top-level orchestration entry point.

This is the single function the backend teammate calls.

Usage
-----
    from backend.services.agents.orchestrator import run_meeting_intelligence

    result = run_meeting_intelligence(
        meeting_id          = 42,
        requested_caps      = [AgentCapability.SUMMARIZER,
                               AgentCapability.ACTION_ITEM],
        db                  = db_session,         # for memory + retrieval
        user_query          = "What did we decide about the budget?",
        session_id          = "sess_abc123",      # for multi-turn QA memory
        user_id             = 7,                  # for cross-meeting context
        use_cache           = True,               # skip agents with cached output
    )

    # result is a MeetingIntelligenceResult Pydantic model
    print(result.model_dump_json(indent=2))

FastAPI route example (backend teammate wires this):
-----------------------------------------------------
    @router.post("/meetings/{meeting_id}/intelligence")
    def run_intelligence(
        meeting_id: int,
        body: IntelligenceRequest,
        db: Session = Depends(get_db),
        current_user: User = Depends(get_current_user),
    ):
        result = run_meeting_intelligence(
            meeting_id     = meeting_id,
            requested_caps = body.capabilities,
            db             = db,
            user_query     = body.question,
            session_id     = body.session_id,
            user_id        = current_user.id,
        )
        return result.model_dump()
"""

from __future__ import annotations

import logging
from typing import List, Optional

from langchain_core.messages import BaseMessage
from sqlalchemy.orm import Session

from backend.services.agents.graph import meeting_graph
from backend.services.agents.memory import agent_memory
from backend.services.agents.schemas import (
    AgentCapability,
    AgentError,
    MeetingIntelligenceResult,
)
from backend.services.agents.state import ChunkContext, make_initial_state

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Capability → state key for cache restoration
# ---------------------------------------------------------------------------

_CAP_STATE_KEY: dict = {
    AgentCapability.SUMMARIZER:  "summarizer_output",
    AgentCapability.ACTION_ITEM: "action_item_output",
    AgentCapability.DECISION:    "decision_output",
    AgentCapability.RISK:        "risk_output",
    AgentCapability.QA:          "qa_output",
    AgentCapability.FOLLOW_UP:   "follow_up_output",
}


# ---------------------------------------------------------------------------
# Main entry point
# ---------------------------------------------------------------------------

def run_meeting_intelligence(
    meeting_id:      int,
    requested_caps:  List[AgentCapability],
    db:              Session,
    user_query:      Optional[str]          = None,
    session_id:      Optional[str]          = None,
    user_id:         Optional[int]          = None,
    use_cache:       bool                   = True,
    transcript_chunks: Optional[List[ChunkContext]] = None,
) -> MeetingIntelligenceResult:
    """
    Run the multi-agent intelligence graph for a single meeting.

    Parameters
    ----------
    meeting_id : int
        DB primary key of the meeting.
    requested_caps : List[AgentCapability]
        Which agents to run. The Supervisor may narrow this further based
        on user_query. Pass ALL capabilities for a full report.
    db : Session
        Active SQLAlchemy session (used by memory, retrieval, cache).
    user_query : str, optional
        Natural-language question (required for QA agent, optional for others).
    session_id : str, optional
        Stable identifier for a chat session (enables multi-turn QA memory).
        Auto-generated if omitted.
    user_id : int, optional
        User ID for cross-meeting context. If omitted, Tier 3 memory is skipped.
    use_cache : bool
        When True, restore previously-run agent outputs from DB cache and skip
        re-running those agents unless explicitly requested.
    transcript_chunks : list, optional
        Pre-loaded chunks. If None, loaded from DB automatically.

    Returns
    -------
    MeetingIntelligenceResult
        Always returns a result (never raises). Errors are captured in
        result.errors and result.partial is set to True on partial failure.
    """
    import uuid
    _session_id = session_id or str(uuid.uuid4())

    # ── 1. Load conversation history for QA (Tier 1) ─────────────────
    chat_history: List[BaseMessage] = []
    if AgentCapability.QA in requested_caps and session_id:
        chat_history = agent_memory.get_conversation(meeting_id, session_id)
        logger.debug(
            "Loaded %d conversation turns for session=%s", len(chat_history), session_id
        )

    # ── 2. Load transcript chunks if not provided ─────────────────────
    chunks = transcript_chunks or _load_chunks_from_db(meeting_id, db)

    # ── 3. Load meeting metadata ──────────────────────────────────────
    metadata = _load_meeting_metadata(meeting_id, db)

    # ── 4. Restore cached agent outputs (Tier 2) ─────────────────────
    cached_outputs: dict = {}
    caps_to_run = list(requested_caps)

    if use_cache:
        for cap in list(caps_to_run):
            if cap == AgentCapability.QA:
                continue  # never cache QA — always re-run for fresh answers
            cached = agent_memory.get_meeting_cache(db, meeting_id, cap)
            if cached is not None:
                cached_outputs[_CAP_STATE_KEY[cap]] = cached
                caps_to_run.remove(cap)
                logger.info(
                    "Cache hit: skipping %s for meeting=%d", cap.value, meeting_id
                )

    # ── 5. Build initial state ────────────────────────────────────────
    state = make_initial_state(
        meeting_id        = meeting_id,
        requested_caps    = caps_to_run,
        transcript_chunks = chunks,
        user_query        = user_query,
        meeting_metadata  = metadata,
        chat_history      = chat_history,
    )
    # Inject cached outputs directly into state so the graph sees them
    state.update(cached_outputs)

    # ── 6. Run the graph ──────────────────────────────────────────────
    try:
        final_state = meeting_graph.invoke(state)
    except Exception as exc:
        logger.error(
            "Graph execution failed for meeting=%d: %s", meeting_id, exc
        )
        return MeetingIntelligenceResult(
            meeting_id      = meeting_id,
            capabilities_run= [],
            errors          = [AgentError(agent="graph", message=str(exc))],
            partial         = True,
        )

    # ── 7. Extract result ─────────────────────────────────────────────
    result: MeetingIntelligenceResult = final_state.get(
        "final_result",
        MeetingIntelligenceResult(
            meeting_id      = meeting_id,
            capabilities_run= requested_caps,
            errors          = [AgentError(
                agent="orchestrator",
                message="Graph finished but _final_result was not set"
            )],
            partial         = True,
        ),
    )

    # ── 8. Restore cached outputs into result ─────────────────────────
    if use_cache:
        _merge_cached_into_result(result, cached_outputs)

    # ── 9. Save new outputs to cache (Tier 2) ─────────────────────────
    _cache_new_outputs(db, meeting_id, result, caps_to_run)

    # ── 10. Save QA conversation history (Tier 1) ─────────────────────
    if AgentCapability.QA in requested_caps:
        new_history = final_state.get("chat_history", [])
        agent_memory.save_conversation(meeting_id, _session_id, new_history)

    # ── 11. Update cross-meeting context (Tier 3) ─────────────────────
    if user_id is not None:
        agent_memory.update_cross_meeting_context(user_id, meeting_id, result)

    logger.info(
        "Intelligence complete: meeting=%d  caps=%s  errors=%d  partial=%s",
        meeting_id,
        [c.value for c in result.capabilities_run],
        len(result.errors),
        result.partial,
    )
    return result


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _load_chunks_from_db(
    meeting_id: int,
    db:         Session,
) -> List[ChunkContext]:
    """Load all completed-embedding chunks for a meeting from the DB."""
    try:
        from backend.models.meeting_chunk import EmbeddingStatus, MeetingChunk
        rows = (
            db.query(MeetingChunk)
            .filter(
                MeetingChunk.meeting_id      == meeting_id,
                MeetingChunk.embedding_status == EmbeddingStatus.COMPLETED.value,
            )
            .order_by(MeetingChunk.chunk_index)
            .all()
        )
        chunks: List[ChunkContext] = [
            ChunkContext(
                chunk_id   = r.id,
                text       = r.text,
                speaker    = r.speaker,
                start_time = r.start_time,
                end_time   = r.end_time,
                score      = None,
            )
            for r in rows
        ]
        logger.debug(
            "Loaded %d chunks from DB for meeting=%d", len(chunks), meeting_id
        )
        return chunks
    except Exception as exc:
        logger.warning("Could not load chunks for meeting=%d: %s", meeting_id, exc)
        return []


def _load_meeting_metadata(
    meeting_id: int,
    db:         Session,
) -> dict:
    """Load lightweight meeting metadata (title, duration, language)."""
    try:
        from backend.models.meeting import Meeting
        m = db.query(Meeting).filter(Meeting.id == meeting_id).first()
        if not m:
            return {}
        return {
            "title":    m.title,
            "duration": m.duration,
            "language": m.language,
            "status":   m.status,
        }
    except Exception as exc:
        logger.warning("Could not load metadata for meeting=%d: %s", meeting_id, exc)
        return {}


def _merge_cached_into_result(
    result:         MeetingIntelligenceResult,
    cached_outputs: dict,
) -> None:
    """Write cached outputs into the result object where fields are still None."""
    if result.summary     is None and "summarizer_output"   in cached_outputs:
        result.summary     = cached_outputs["summarizer_output"]
    if result.action_items is None and "action_item_output" in cached_outputs:
        result.action_items = cached_outputs["action_item_output"]
    if result.decisions    is None and "decision_output"    in cached_outputs:
        result.decisions    = cached_outputs["decision_output"]
    if result.risks        is None and "risk_output"        in cached_outputs:
        result.risks        = cached_outputs["risk_output"]
    if result.follow_up    is None and "follow_up_output"   in cached_outputs:
        result.follow_up    = cached_outputs["follow_up_output"]


def _cache_new_outputs(
    db:          Session,
    meeting_id:  int,
    result:      MeetingIntelligenceResult,
    caps_run:    List[AgentCapability],
) -> None:
    """Persist newly-generated agent outputs to the DB cache."""
    cap_result_map = {
        AgentCapability.SUMMARIZER:  result.summary,
        AgentCapability.ACTION_ITEM: result.action_items,
        AgentCapability.DECISION:    result.decisions,
        AgentCapability.RISK:        result.risks,
        AgentCapability.FOLLOW_UP:   result.follow_up,
        # QA is intentionally excluded from caching
    }
    for cap in caps_run:
        output = cap_result_map.get(cap)
        if output is not None:
            agent_memory.save_meeting_cache(db, meeting_id, cap, output)
