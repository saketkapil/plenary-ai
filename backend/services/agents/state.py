"""
backend/services/agents/state.py

Phase 4 — Shared LangGraph state object.

MeetingAgentState is the single typed dict that flows through every node
in the graph.  All agent nodes READ from it and WRITE only their own
output key — they never touch another agent's key.

Design rules
------------
- All fields are Optional / have defaults so nodes can be tested in
  isolation without a fully-populated state.
- agent_outputs mirrors MeetingIntelligenceResult's per-agent slots.
- errors accumulates across nodes; the graph never clears it.
- retry_count tracks per-agent retries inside the Supervisor.
"""

from __future__ import annotations

from typing import Annotated, Any, Dict, List, Optional

from langgraph.graph import add_messages
from langchain_core.messages import BaseMessage
from typing_extensions import TypedDict

from backend.services.agents.schemas import (
    ActionItemOutput,
    AgentCapability,
    AgentError,
    DecisionOutput,
    FollowUpOutput,
    InsightsOutput,
    QAOutput,
    RecommendationOutput,
    RiskOutput,
    SupervisorOutput,
    SummarizerOutput,
)


def _merge_errors(
    left: List[AgentError],
    right: List[AgentError],
) -> List[AgentError]:
    """Reducer: accumulate errors from parallel nodes."""
    return list(left or []) + list(right or [])


# ---------------------------------------------------------------------------
# Transcript chunk as seen by agents (lightweight — no numpy vectors)
# ---------------------------------------------------------------------------

class ChunkContext(TypedDict, total=False):
    chunk_id:   int
    text:       str
    speaker:    Optional[str]
    start_time: Optional[float]
    end_time:   Optional[float]
    score:      Optional[float]   # similarity score when retrieved via RAG


# ---------------------------------------------------------------------------
# Main shared state
# ---------------------------------------------------------------------------

class MeetingAgentState(TypedDict, total=False):
    # ── Inputs set by the orchestrator before the graph runs ────────────
    meeting_id:         int
    user_query:         Optional[str]          # present for QA / chat turns
    requested_caps:     List[AgentCapability]  # which agents to run
    transcript_chunks:  List[ChunkContext]     # all chunks for this meeting
    meeting_metadata:   Dict[str, Any]         # title, duration, language, …

    # ── Conversation history (QA agent, multi-turn) ──────────────────────
    # add_messages reducer appends new messages rather than replacing the list
    chat_history: Annotated[List[BaseMessage], add_messages]

    # ── Supervisor output ────────────────────────────────────────────────
    supervisor_output:  Optional[SupervisorOutput]

    # ── Per-agent outputs (None until the agent node runs) ───────────────
    summarizer_output:   Optional[SummarizerOutput]
    action_item_output:  Optional[ActionItemOutput]
    decision_output:     Optional[DecisionOutput]
    risk_output:         Optional[RiskOutput]
    qa_output:           Optional[QAOutput]
    follow_up_output:    Optional[FollowUpOutput]
    insights_output:          Optional[InsightsOutput]         # Phase 5.4
    recommendations_output:   Optional[RecommendationOutput]   # Phase 5.5

    # ── Control flow ─────────────────────────────────────────────────────
    # Maps agent name → retry count remaining (starts at MAX_RETRIES)
    retry_counts:       Dict[str, int]
    # Accumulated errors — merged across all parallel nodes via reducer
    errors:             Annotated[List[AgentError], _merge_errors]
    # Set to True by the merge node when the run is finished
    finished:           bool
    # Final assembled result written by the merge node
    final_result:       Optional[Any]


# ---------------------------------------------------------------------------
# Default initial state factory
# ---------------------------------------------------------------------------

def make_initial_state(
    meeting_id:         int,
    requested_caps:     List[AgentCapability],
    transcript_chunks:  List[ChunkContext],
    user_query:         Optional[str]          = None,
    meeting_metadata:   Optional[Dict[str, Any]] = None,
    chat_history:       Optional[List[BaseMessage]] = None,
) -> MeetingAgentState:
    """Return a fully-initialised state dict for graph.invoke()."""
    return MeetingAgentState(
        meeting_id         = meeting_id,
        user_query         = user_query,
        requested_caps     = requested_caps,
        transcript_chunks  = transcript_chunks,
        meeting_metadata   = meeting_metadata or {},
        chat_history       = chat_history or [],
        supervisor_output  = None,
        summarizer_output  = None,
        action_item_output = None,
        decision_output    = None,
        risk_output        = None,
        qa_output          = None,
        follow_up_output   = None,
        insights_output           = None,
        recommendations_output    = None,
        retry_counts       = {},
        errors             = [],
        finished           = False,
        final_result       = None,
    )
