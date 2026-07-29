"""
backend/tests/agents/fixtures.py

Shared test fixtures — sample transcript chunks and pre-built states.
All fixtures are pure Python (no DB, no LLM calls).
"""

from __future__ import annotations

from typing import List

from backend.services.agents.schemas import (
    ActionItem,
    ActionItemOutput,
    Decision,
    DecisionOutput,
    FollowUpOutput,
    Priority,
    RiskItem,
    RiskOutput,
    Severity,
    SummarizerOutput,
    TopicSummary,
    TranscriptRef,
)
from backend.services.agents.state import ChunkContext, MeetingAgentState, make_initial_state
from backend.services.agents.schemas import AgentCapability


# ---------------------------------------------------------------------------
# Sample transcript chunks
# ---------------------------------------------------------------------------

SAMPLE_CHUNKS: List[ChunkContext] = [
    ChunkContext(
        chunk_id   = 1,
        text       = "Alice: We need to finalize the Q3 roadmap by Friday. Everyone needs to review the draft before then.",
        speaker    = "Alice",
        start_time = 60.0,
        end_time   = 90.0,
        score      = None,
    ),
    ChunkContext(
        chunk_id   = 2,
        text       = "Bob: I agree. The mobile team is completely blocked on the auth service dependency. It's critical.",
        speaker    = "Bob",
        start_time = 92.0,
        end_time   = 120.0,
        score      = None,
    ),
    ChunkContext(
        chunk_id   = 3,
        text       = "Alice: Let's schedule a follow-up with the auth team for Thursday. Bob can you own that?",
        speaker    = "Alice",
        start_time = 122.0,
        end_time   = 150.0,
        score      = None,
    ),
    ChunkContext(
        chunk_id   = 4,
        text       = "Bob: Sure. I'll set it up by end of day today. Also, we've agreed to increase the marketing budget by 15% for Q4.",
        speaker    = "Bob",
        start_time = 152.0,
        end_time   = 185.0,
        score      = None,
    ),
    ChunkContext(
        chunk_id   = 5,
        text       = "Sarah: There's a dependency on the legal team to sign off on the data processing agreement before we can go live in the EU.",
        speaker    = "Sarah",
        start_time = 190.0,
        end_time   = 225.0,
        score      = None,
    ),
    ChunkContext(
        chunk_id   = 6,
        text       = "Alice: Good point. We need to chase legal this week. That's a high priority. Sarah, can you take that action?",
        speaker    = "Alice",
        start_time = 227.0,
        end_time   = 255.0,
        score      = None,
    ),
    ChunkContext(
        chunk_id   = 7,
        text       = "Sarah: Yes I'll follow up with legal by Wednesday. The Q3 roadmap was approved by the team.",
        speaker    = "Sarah",
        start_time = 257.0,
        end_time   = 290.0,
        score      = None,
    ),
]

EMPTY_CHUNKS: List[ChunkContext] = []


# ---------------------------------------------------------------------------
# Pre-built states
# ---------------------------------------------------------------------------

def make_full_state(caps: List[AgentCapability] = None) -> MeetingAgentState:
    """State with all transcript chunks loaded, no user query."""
    return make_initial_state(
        meeting_id        = 42,
        requested_caps    = caps or list(AgentCapability),
        transcript_chunks = SAMPLE_CHUNKS,
        meeting_metadata  = {
            "title":    "Q3 Planning Meeting",
            "duration": 300.0,
            "language": "en",
        },
    )


def make_qa_state(question: str) -> MeetingAgentState:
    """State for a QA-only run with a pre-loaded question."""
    return make_initial_state(
        meeting_id        = 42,
        requested_caps    = [AgentCapability.QA],
        transcript_chunks = SAMPLE_CHUNKS,
        user_query        = question,
    )


def make_empty_state() -> MeetingAgentState:
    """State with no transcript chunks (tests graceful degradation)."""
    return make_initial_state(
        meeting_id        = 99,
        requested_caps    = [AgentCapability.SUMMARIZER, AgentCapability.ACTION_ITEM],
        transcript_chunks = [],
    )


# ---------------------------------------------------------------------------
# Pre-built upstream outputs (for Follow-Up agent isolation tests)
# ---------------------------------------------------------------------------

SAMPLE_SUMMARIZER_OUTPUT = SummarizerOutput(
    executive_summary  = "The team finalized the Q3 roadmap and identified a critical auth blocker.",
    detailed_summary   = "Alice opened the session by calling for Q3 roadmap finalization by Friday. Bob highlighted a critical mobile blocker on the auth service. A follow-up was scheduled for Thursday. The marketing budget was increased 15% for Q4. Sarah flagged a legal dependency for EU go-live.",
    key_highlights     = [
        "Q3 roadmap to be finalized by Friday.",
        "Mobile team blocked on auth service — critical.",
        "Marketing budget increased 15% for Q4.",
    ],
    discussion_points  = ["Q3 roadmap", "Auth service blocker", "Marketing budget", "EU legal dependency"],
    topic_summaries    = [
        TopicSummary(topic="Q3 Roadmap", summary="Alice pushed for Friday finalization. Team approved the roadmap."),
        TopicSummary(topic="Auth Blocker", summary="Bob flagged critical blocker. Thursday follow-up scheduled with Bob owning it."),
        TopicSummary(topic="EU Legal", summary="Sarah to chase legal sign-off by Wednesday."),
    ],
)

SAMPLE_ACTION_ITEM_OUTPUT = ActionItemOutput(
    action_items=[
        ActionItem(
            task     = "Schedule follow-up with auth team",
            owner    = "Bob",
            deadline = "Thursday",
            priority = Priority.HIGH,
            status   = "open",
            source   = TranscriptRef(chunk_id=3, start_time=122.0, end_time=150.0,
                                     quote="Let's schedule a follow-up with the auth team for Thursday."),
        ),
        ActionItem(
            task     = "Follow up with legal on EU data processing agreement",
            owner    = "Sarah",
            deadline = "Wednesday",
            priority = Priority.HIGH,
            status   = "open",
            source   = TranscriptRef(chunk_id=6, start_time=227.0, end_time=255.0,
                                     quote="We need to chase legal this week."),
        ),
    ],
)

SAMPLE_DECISION_OUTPUT = DecisionOutput(
    decisions=[
        Decision(
            description   = "Q3 roadmap approved by the team.",
            decision_type = "approval",
            participants  = ["Alice", "Bob", "Sarah"],
            source        = TranscriptRef(chunk_id=7, start_time=257.0, end_time=290.0,
                                          quote="The Q3 roadmap was approved by the team."),
        ),
        Decision(
            description   = "Marketing budget increased by 15% for Q4.",
            decision_type = "decision",
            participants  = ["Bob"],
            source        = TranscriptRef(chunk_id=4, start_time=152.0, end_time=185.0,
                                          quote="we've agreed to increase the marketing budget by 15% for Q4."),
        ),
    ],
)
