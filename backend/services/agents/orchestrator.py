"""
backend/services/agents/orchestrator.py

Phase 4 / Phase 5 — Top-level orchestration entry point.

Phase 5 additions
-----------------
- generate_timeline   : opt-in post-processing (include_timeline=True)
- generate_speaker_insights : opt-in post-processing (include_speaker_insights=True)
- run_insights_node   : opt-in LangGraph node (include_insights=True)
- run_recommendations_node : opt-in LangGraph node (include_recommendations=True)
All Phase 5 features default to False so existing callers are unaffected.

This is the single function the backend teammate calls.

Usage
-----
    from backend.services.agents.orchestrator import run_meeting_intelligence

    result = run_meeting_intelligence(
        meeting_id          = 42,
        requested_caps      = [AgentCapability.SUMMARIZER,
                               AgentCapability.ACTION_ITEM],
        db                  = db_session,
        user_query          = "What did we decide about the budget?",
        session_id          = "sess_abc123",
        user_id             = 7,
        use_cache           = True,
        include_timeline    = True,    # Phase 5 opt-in
    )

FastAPI route example (backend teammate wires this):
-----------------------------------------------------
    @router.post("/meetings/{meeting_id}/intelligence")
    def run_intelligence(...):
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
    AgentCapability.SUMMARIZER:      "summarizer_output",
    AgentCapability.ACTION_ITEM:     "action_item_output",
    AgentCapability.DECISION:        "decision_output",
    AgentCapability.RISK:            "risk_output",
    AgentCapability.QA:              "qa_output",
    AgentCapability.FOLLOW_UP:       "follow_up_output",
    AgentCapability.INSIGHTS:        "insights_output",         # Phase 5.4
    AgentCapability.RECOMMENDATIONS: "recommendations_output",  # Phase 5.5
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
    # ── Phase 5 opt-in post-processing ───────────────────────────────
    include_timeline:           bool = False,
    include_speaker_insights:   bool = False,
    include_insights:           bool = False,
    include_recommendations:    bool = False,
) -> MeetingIntelligenceResult:
    """
    Run the multi-agent intelligence graph for a single meeting.

    Parameters
    ----------
    meeting_id : int
    requested_caps : List[AgentCapability]
    db : Session
    user_query : str, optional
    session_id : str, optional
    user_id : int, optional
    use_cache : bool
    transcript_chunks : list, optional
    include_timeline : bool
        Phase 5.2 — generate Timeline from agent outputs (no LLM call).
    include_speaker_insights : bool
        Phase 5.3 — per-speaker participation breakdown (no LLM call).
    include_insights : bool
        Phase 5.4 — cross-cutting meeting insights (LangGraph node).
    include_recommendations : bool
        Phase 5.5 — smart recommendations with citations (LangGraph node).

    Returns
    -------
    MeetingIntelligenceResult
        Always returns a result. Errors are captured in result.errors.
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

    # ── 12. Phase 5 post-processing (opt-in) ─────────────────────────
    if include_timeline:
        try:
            from backend.services.agents.timeline import generate_timeline
            result.timeline = generate_timeline(
                action_items    = result.action_items,
                decisions       = result.decisions,
                risks           = result.risks,
                chunks          = chunks,
                topic_summaries = (
                    result.summary.topic_summaries if result.summary else []
                ),
            )
            logger.info(
                "Timeline: %d events for meeting=%d",
                result.timeline.total, meeting_id,
            )
        except Exception as exc:
            logger.warning("Timeline post-processing failed: %s", exc)

    if include_speaker_insights:
        try:
            from backend.services.agents.speaker_insights import generate_speaker_insights
            result.speaker_insights = generate_speaker_insights(
                chunks       = chunks,
                action_items = result.action_items,
                decisions    = result.decisions,
            )
            logger.info(
                "SpeakerInsights: %d speakers for meeting=%d",
                result.speaker_insights.total_speakers, meeting_id,
            )
        except Exception as exc:
            logger.warning("SpeakerInsights post-processing failed: %s", exc)

    if include_insights:
        try:
            from backend.services.agents.insights import insights_node
            insights_state = {**final_state}
            insights_result = insights_node(insights_state)
            result.insights = insights_result.get("insights_output")
        except Exception as exc:
            logger.warning("Insights node failed: %s", exc)

    if include_recommendations:
        try:
            from backend.services.agents.recommendations import recommendations_node
            reco_state  = {**final_state}
            reco_result = recommendations_node(reco_state)
            result.recommendations = reco_result.get("recommendations_output")
        except Exception as exc:
            logger.warning("Recommendations node failed: %s", exc)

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
    if result.summary         is None and "summarizer_output"      in cached_outputs:
        result.summary         = cached_outputs["summarizer_output"]
    if result.action_items    is None and "action_item_output"     in cached_outputs:
        result.action_items    = cached_outputs["action_item_output"]
    if result.decisions       is None and "decision_output"        in cached_outputs:
        result.decisions       = cached_outputs["decision_output"]
    if result.risks           is None and "risk_output"            in cached_outputs:
        result.risks           = cached_outputs["risk_output"]
    if result.follow_up       is None and "follow_up_output"       in cached_outputs:
        result.follow_up       = cached_outputs["follow_up_output"]
    if result.insights        is None and "insights_output"        in cached_outputs:
        result.insights        = cached_outputs["insights_output"]
    if result.recommendations is None and "recommendations_output" in cached_outputs:
        result.recommendations = cached_outputs["recommendations_output"]


def _cache_new_outputs(
    db:          Session,
    meeting_id:  int,
    result:      MeetingIntelligenceResult,
    caps_run:    List[AgentCapability],
) -> None:
    """Persist newly-generated agent outputs to the DB cache."""
    cap_result_map = {
        AgentCapability.SUMMARIZER:      result.summary,
        AgentCapability.ACTION_ITEM:     result.action_items,
        AgentCapability.DECISION:        result.decisions,
        AgentCapability.RISK:            result.risks,
        AgentCapability.FOLLOW_UP:       result.follow_up,
        AgentCapability.INSIGHTS:        result.insights,         # Phase 5.4
        AgentCapability.RECOMMENDATIONS: result.recommendations,  # Phase 5.5
        # QA is intentionally excluded from caching
    }
    for cap in caps_run:
        output = cap_result_map.get(cap)
        if output is not None:
            agent_memory.save_meeting_cache(db, meeting_id, cap, output)
