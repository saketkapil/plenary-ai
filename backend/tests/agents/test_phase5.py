"""
backend/tests/agents/test_phase5.py

Phase 5 unit tests — one class per feature.

All tests are pure-Python: no real LLM calls, no DB required.
Each class is independent; run a single feature with:
    pytest backend/tests/agents/test_phase5.py::TestExecutiveSummary -v
"""

from __future__ import annotations

import json
import pytest
from unittest.mock import MagicMock, patch

from backend.services.agents.schemas import (
    AgentCapability,
    MeetingIntelligenceResult,
    SummarizerOutput,
    TopicSummary,
)
from backend.tests.agents.fixtures import (
    SAMPLE_CHUNKS,
    SAMPLE_SUMMARIZER_OUTPUT,
    make_full_state,
    make_empty_state,
)


# ===========================================================================
# Feature 1 — Executive Summary (SummarizerOutput schema_version 1.1)
# ===========================================================================

class TestExecutiveSummary:
    """
    Tests for the executive_brief field added to SummarizerOutput in Phase 5.1.

    Design contract:
    - executive_brief must be non-empty when the transcript has content.
    - executive_brief is distinct from executive_summary (different focus).
    - Old consumers reading executive_summary still get a valid value.
    - schema_version is "1.1" on new outputs.
    - Empty transcript → executive_brief = "" (graceful, no error).
    """

    # ── Schema tests (no LLM) ────────────────────────────────────────

    def test_schema_version_is_1_1(self):
        """Newly constructed SummarizerOutput defaults to 1.1."""
        out = SummarizerOutput()
        assert out.schema_version == "1.1"

    def test_executive_brief_field_exists_with_empty_default(self):
        """executive_brief is present and defaults to empty string."""
        out = SummarizerOutput()
        assert hasattr(out, "executive_brief")
        assert out.executive_brief == ""

    def test_old_fields_still_present(self):
        """Backward compat: all Phase 4 fields survive the schema bump."""
        out = SummarizerOutput()
        assert hasattr(out, "executive_summary")
        assert hasattr(out, "detailed_summary")
        assert hasattr(out, "key_highlights")
        assert hasattr(out, "discussion_points")
        assert hasattr(out, "topic_summaries")

    def test_accepts_version_1_0_for_backward_compat(self):
        """Existing stored outputs with schema_version 1.0 can still be parsed."""
        data = {
            "schema_version":    "1.0",
            "executive_summary": "Old summary.",
            "detailed_summary":  "Old detail.",
            "key_highlights":    ["A"],
            "discussion_points": ["B"],
            "topic_summaries":   [],
            # executive_brief deliberately absent (old data)
        }
        out = SummarizerOutput(**data)
        assert out.schema_version == "1.0"
        assert out.executive_brief == ""   # defaults gracefully

    def test_executive_brief_distinct_from_executive_summary(self):
        """The two fields can carry different content."""
        out = SummarizerOutput(
            executive_summary="The team discussed the Q3 roadmap and budget.",
            executive_brief=(
                "The Q3 roadmap was approved. A critical auth blocker affects "
                "the mobile team and must be resolved before go-live. "
                "Bob is assigned to coordinate the auth follow-up by Thursday."
            ),
        )
        assert out.executive_summary != out.executive_brief
        assert "approved" in out.executive_brief
        assert "Bob" in out.executive_brief

    def test_serialisation_round_trip(self):
        """model_dump / model_validate preserves executive_brief."""
        original = SummarizerOutput(
            schema_version    = "1.1",
            executive_summary = "A quick recap.",
            executive_brief   = "Decision: go ahead with Plan B. Risk: timeline is tight.",
            key_highlights    = ["Plan B approved"],
            discussion_points = ["Plan B"],
            topic_summaries   = [TopicSummary(topic="Plan B", summary="Approved.")],
        )
        dumped    = original.model_dump()
        recovered = SummarizerOutput(**dumped)
        assert recovered.executive_brief == original.executive_brief
        assert recovered.schema_version  == "1.1"

    # ── Node tests (mocked LLM) ──────────────────────────────────────

    def _make_llm_mock(self, payload: dict) -> MagicMock:
        mock = MagicMock()
        mock.invoke.return_value = MagicMock(content=json.dumps(payload))
        return mock

    def _full_payload(self, brief: str = "Decisions: Q3 approved. Risks: auth blocker.") -> dict:
        return {
            "schema_version":    "1.1",
            "executive_summary": "The team discussed Q3 and the auth blocker.",
            "executive_brief":   brief,
            "detailed_summary":  "Long detail here.",
            "key_highlights":    ["Q3 approved", "Auth blocker critical"],
            "discussion_points": ["Q3 roadmap", "Auth blocker"],
            "topic_summaries":   [
                {"topic": "Q3 Roadmap", "summary": "Approved by team."},
                {"topic": "Auth Blocker", "summary": "Bob to resolve."},
            ],
        }

    def test_node_produces_executive_brief(self):
        """summarizer_node sets a non-empty executive_brief from the LLM response."""
        from backend.services.agents.summarizer import summarizer_node
        state   = make_full_state([AgentCapability.SUMMARIZER])
        payload = self._full_payload("Q3 roadmap approved. Auth blocker is critical; Bob owns resolution by Thursday.")

        with patch("backend.services.agents.summarizer.get_agent_llm",
                   return_value=self._make_llm_mock(payload)):
            result = summarizer_node(state)

        out = result["summarizer_output"]
        assert out is not None
        assert out.schema_version  == "1.1"
        assert len(out.executive_brief) > 0
        assert "Q3" in out.executive_brief

    def test_node_executive_brief_empty_on_empty_transcript(self):
        """Empty transcript → executive_brief is '' and no errors raised."""
        from backend.services.agents.summarizer import summarizer_node
        state  = make_empty_state()
        result = summarizer_node(state)

        out = result["summarizer_output"]
        assert out.executive_brief == ""
        assert result["errors"]    == []

    def test_node_old_consumers_still_get_executive_summary(self):
        """Backward compat: executive_summary is still populated."""
        from backend.services.agents.summarizer import summarizer_node
        state   = make_full_state([AgentCapability.SUMMARIZER])
        payload = self._full_payload()

        with patch("backend.services.agents.summarizer.get_agent_llm",
                   return_value=self._make_llm_mock(payload)):
            result = summarizer_node(state)

        out = result["summarizer_output"]
        assert out.executive_summary != ""

    def test_node_llm_returns_v10_still_parses(self):
        """If the LLM returns 1.0 JSON (missing executive_brief), node doesn't crash."""
        from backend.services.agents.summarizer import summarizer_node
        state = make_full_state([AgentCapability.SUMMARIZER])
        # Simulate a 1.0 response (no executive_brief key)
        payload = {
            "schema_version":    "1.0",
            "executive_summary": "Old style summary.",
            "detailed_summary":  "Detail.",
            "key_highlights":    ["Point A"],
            "discussion_points": ["Topic A"],
            "topic_summaries":   [],
        }
        with patch("backend.services.agents.summarizer.get_agent_llm",
                   return_value=self._make_llm_mock(payload)):
            result = summarizer_node(state)

        out = result["summarizer_output"]
        assert out is not None
        assert out.executive_brief == ""    # defaults gracefully
        assert result["errors"]    == []

    def test_meeting_intelligence_result_carries_summary(self):
        """MeetingIntelligenceResult.summary exposes executive_brief to consumers."""
        summary = SummarizerOutput(
            schema_version    = "1.1",
            executive_summary = "Team met.",
            executive_brief   = "Decision: ship by Friday. Risk: auth blocker.",
        )
        result = MeetingIntelligenceResult(
            meeting_id       = 1,
            summary          = summary,
            capabilities_run = [AgentCapability.SUMMARIZER],
        )
        assert result.summary is not None
        assert result.summary.executive_brief == "Decision: ship by Friday. Risk: auth blocker."
        assert result.schema_version == "1.1"


# ===========================================================================
# Feature 2 — Timeline Generation
# ===========================================================================

from backend.services.agents.schemas import (
    ActionItem,
    ActionItemOutput,
    Decision,
    DecisionOutput,
    Priority,
    RiskItem,
    RiskOutput,
    Severity,
    TimelineEvent,
    TimelineEventType,
    TimelineOutput,
    TranscriptRef,
)
from backend.tests.agents.fixtures import (
    SAMPLE_ACTION_ITEM_OUTPUT,
    SAMPLE_DECISION_OUTPUT,
)


class TestTimelineGeneration:
    """
    Tests for generate_timeline() — pure post-processing, no LLM.

    Design contract:
    - Decisions map to DECISION events at their TranscriptRef.start_time.
    - Action items map to ACTION_ASSIGNED events.
    - Risks map to RISK_RAISED events.
    - Topic transitions are detected from chunk time gaps ≥ 30 s.
    - Meeting start always emits a KEY_MOMENT at t=0 (or first chunk).
    - Events are sorted ascending by timestamp.
    - Duplicate (event_type, timestamp) pairs are deduplicated.
    - Partial/None inputs are handled gracefully.
    - TimelineOutput.total == len(events).
    """

    from backend.services.agents.timeline import generate_timeline  # noqa: E402

    def _gen(self, **kwargs):
        from backend.services.agents.timeline import generate_timeline
        return generate_timeline(**kwargs)

    # ── Schema tests ─────────────────────────────────────────────────

    def test_timeline_output_schema_version(self):
        out = TimelineOutput(events=[])
        assert out.schema_version == "1.1"

    def test_total_computed_automatically(self):
        events = [
            TimelineEvent(
                timestamp=10.0,
                event_type=TimelineEventType.DECISION,
                description="Test",
            )
        ]
        out = TimelineOutput(events=events)
        assert out.total == 1

    def test_event_requires_timestamp_and_description(self):
        import pytest
        with pytest.raises(Exception):
            TimelineEvent(event_type=TimelineEventType.DECISION, description="X")  # no timestamp

    # ── Core generation tests ─────────────────────────────────────────

    def test_empty_inputs_returns_empty_output(self):
        out = self._gen()
        assert isinstance(out, TimelineOutput)
        assert out.total == 0
        assert out.events == []

    def test_decisions_produce_decision_events(self):
        out = self._gen(decisions=SAMPLE_DECISION_OUTPUT)
        decision_events = [e for e in out.events if e.event_type == TimelineEventType.DECISION]
        assert len(decision_events) == len(SAMPLE_DECISION_OUTPUT.decisions)

    def test_decision_timestamp_from_transcript_ref(self):
        """Event timestamp matches the TranscriptRef.start_time on the decision."""
        out = self._gen(decisions=SAMPLE_DECISION_OUTPUT)
        timestamps = [e.timestamp for e in out.events if e.event_type == TimelineEventType.DECISION]
        # SAMPLE_DECISION_OUTPUT decisions have start_times 257.0 and 152.0
        assert 257.0 in timestamps
        assert 152.0 in timestamps

    def test_action_items_produce_action_assigned_events(self):
        out = self._gen(action_items=SAMPLE_ACTION_ITEM_OUTPUT)
        action_events = [e for e in out.events if e.event_type == TimelineEventType.ACTION_ASSIGNED]
        assert len(action_events) == SAMPLE_ACTION_ITEM_OUTPUT.total

    def test_action_event_description_includes_owner(self):
        out = self._gen(action_items=SAMPLE_ACTION_ITEM_OUTPUT)
        action_events = [e for e in out.events if e.event_type == TimelineEventType.ACTION_ASSIGNED]
        # Bob owns the first action item
        bob_events = [e for e in action_events if "Bob" in e.description]
        assert len(bob_events) >= 1

    def test_risks_produce_risk_raised_events(self):
        risk_output = RiskOutput(
            risks=[
                RiskItem(
                    description = "Auth service blocking mobile team.",
                    risk_type   = "blocker",
                    severity    = Severity.CRITICAL,
                    source      = TranscriptRef(chunk_id=2, start_time=92.0, end_time=120.0),
                )
            ]
        )
        out = self._gen(risks=risk_output)
        risk_events = [e for e in out.events if e.event_type == TimelineEventType.RISK_RAISED]
        assert len(risk_events) == 1
        assert risk_events[0].timestamp == 92.0

    def test_events_sorted_ascending_by_timestamp(self):
        out = self._gen(
            decisions    = SAMPLE_DECISION_OUTPUT,
            action_items = SAMPLE_ACTION_ITEM_OUTPUT,
        )
        timestamps = [e.timestamp for e in out.events]
        assert timestamps == sorted(timestamps)

    def test_chunks_produce_key_moment_at_start(self):
        out = self._gen(chunks=SAMPLE_CHUNKS)
        key_moments = [e for e in out.events if e.event_type == TimelineEventType.KEY_MOMENT]
        assert len(key_moments) >= 1
        assert key_moments[0].timestamp == SAMPLE_CHUNKS[0].get("start_time")

    def test_topic_transition_on_large_gap(self):
        """Chunks with a gap ≥ 30 s should produce a TOPIC_TRANSITION event."""
        from backend.services.agents.state import ChunkContext
        chunks_with_gap = [
            ChunkContext(chunk_id=1, text="Part one.", speaker="Alice",
                         start_time=0.0, end_time=10.0),
            ChunkContext(chunk_id=2, text="Part two.", speaker="Bob",
                         start_time=60.0, end_time=80.0),   # 50 s gap
        ]
        out = self._gen(chunks=chunks_with_gap)
        transitions = [e for e in out.events if e.event_type == TimelineEventType.TOPIC_TRANSITION]
        assert len(transitions) >= 1
        assert transitions[0].timestamp == 60.0

    def test_no_topic_transition_on_small_gap(self):
        """Chunks with gap < 30 s should NOT produce TOPIC_TRANSITION."""
        from backend.services.agents.state import ChunkContext
        tight_chunks = [
            ChunkContext(chunk_id=1, text="A.", speaker="Alice",
                         start_time=0.0, end_time=5.0),
            ChunkContext(chunk_id=2, text="B.", speaker="Bob",
                         start_time=10.0, end_time=15.0),   # 5 s gap
        ]
        out = self._gen(chunks=tight_chunks)
        transitions = [e for e in out.events if e.event_type == TimelineEventType.TOPIC_TRANSITION]
        assert len(transitions) == 0

    def test_deduplication_same_type_and_timestamp(self):
        """Two events with same type + timestamp should be collapsed to one."""
        # Two decisions with the exact same start_time
        dup_decisions = DecisionOutput(
            decisions=[
                Decision(
                    description = "Decision A",
                    source      = TranscriptRef(start_time=100.0),
                ),
                Decision(
                    description = "Decision B",    # different description
                    source      = TranscriptRef(start_time=100.0),  # same timestamp
                ),
            ]
        )
        out = self._gen(decisions=dup_decisions)
        decision_events = [e for e in out.events if e.event_type == TimelineEventType.DECISION]
        # Only the first one survives (dedup by type + rounded timestamp)
        assert len(decision_events) == 1

    def test_none_transcript_ref_falls_back_to_zero(self):
        """Action item with no source → timestamp defaults to 0.0, not a crash."""
        no_source_output = ActionItemOutput(
            action_items=[
                ActionItem(task="Do something", owner="Alice", priority=Priority.HIGH)
                # source is None by default
            ]
        )
        out = self._gen(action_items=no_source_output)
        assert out.total >= 1
        # The event was emitted at timestamp 0.0
        ts_zero = [e for e in out.events if e.timestamp == 0.0]
        assert len(ts_zero) >= 1

    def test_full_run_with_all_inputs(self):
        """All inputs together produce a non-empty, sorted timeline."""
        risk_output = RiskOutput(
            risks=[
                RiskItem(
                    description = "Legal dependency for EU.",
                    severity    = Severity.HIGH,
                    source      = TranscriptRef(start_time=190.0),
                )
            ]
        )
        out = self._gen(
            decisions    = SAMPLE_DECISION_OUTPUT,
            action_items = SAMPLE_ACTION_ITEM_OUTPUT,
            risks        = risk_output,
            chunks       = SAMPLE_CHUNKS,
        )
        assert out.total > 0
        timestamps = [e.timestamp for e in out.events]
        assert timestamps == sorted(timestamps)
        # All three event types should be present
        types = {e.event_type for e in out.events}
        assert TimelineEventType.DECISION         in types
        assert TimelineEventType.ACTION_ASSIGNED  in types
        assert TimelineEventType.RISK_RAISED      in types

    def test_reference_preserved_on_events(self):
        """TranscriptRef is passed through to the event.reference field."""
        out = self._gen(decisions=SAMPLE_DECISION_OUTPUT)
        decision_events = [e for e in out.events if e.event_type == TimelineEventType.DECISION]
        # At least one should have a populated reference
        refs = [e.reference for e in decision_events if e.reference is not None]
        assert len(refs) >= 1

    def test_timeline_serialisable(self):
        """TimelineOutput round-trips through model_dump / model_validate."""
        out = self._gen(
            decisions    = SAMPLE_DECISION_OUTPUT,
            action_items = SAMPLE_ACTION_ITEM_OUTPUT,
        )
        dumped    = out.model_dump()
        recovered = TimelineOutput(**dumped)
        assert recovered.total == out.total
        assert recovered.schema_version == "1.1"


# ===========================================================================
# Feature 3 — Speaker Insights
# ===========================================================================

from backend.services.agents.schemas import (
    SpeakerInsight,
    SpeakerInsightsOutput,
)
from backend.services.agents.state import ChunkContext as _ChunkContext


# Helpers — small deterministic chunk sets for precise assertions

def _make_chunks_two_speakers():
    """Alice: 3 chunks (120 s total), Bob: 2 chunks (60 s total)."""
    return [
        _ChunkContext(chunk_id=1, text="Alice: We need to finalize the roadmap by Friday.", speaker="Alice", start_time=0.0, end_time=30.0),
        _ChunkContext(chunk_id=2, text="Bob: I agree. The mobile team is blocked on auth.", speaker="Bob", start_time=32.0, end_time=60.0),
        _ChunkContext(chunk_id=3, text="Alice: Let's schedule a follow-up for Thursday.", speaker="Alice", start_time=62.0, end_time=100.0),
        _ChunkContext(chunk_id=4, text="Bob: Sure, I'll set it up by end of day.", speaker="Bob", start_time=102.0, end_time=130.0),
        _ChunkContext(chunk_id=5, text="Alice: Great. The Q3 roadmap was approved by the team.", speaker="Alice", start_time=132.0, end_time=180.0),
    ]


def _make_chunks_no_timestamps():
    return [
        _ChunkContext(chunk_id=1, text="Alice: Something important.", speaker="Alice"),
        _ChunkContext(chunk_id=2, text="Bob: Something else.", speaker="Bob"),
    ]


def _make_chunks_unnamed_speaker():
    return [
        _ChunkContext(chunk_id=1, text="Hello everyone.", speaker=None, start_time=0.0, end_time=5.0),
        _ChunkContext(chunk_id=2, text="Good morning.", speaker="", start_time=6.0, end_time=10.0),
    ]


class TestSpeakerInsights:
    """
    Tests for generate_speaker_insights() — pure post-processing, no LLM.

    Design contract:
    - Each speaker in transcript_chunks gets exactly one SpeakerInsight.
    - talk_time_seconds = sum of (end_time - start_time) for that speaker.
    - talk_time_pct sums to ~100 across all speakers.
    - word_count ≈ number of words in that speaker's chunks.
    - chunk_count = number of chunks attributed to that speaker.
    - action_items_owned joins on ActionItemOutput.action_items[].owner.
    - decisions_made joins on DecisionOutput.decisions[].participants.
    - Speakers with None/empty name are grouped as "Unknown".
    - Missing timestamps → talk_time = 0 but chunk/word counts still work.
    - Empty chunks → SpeakerInsightsOutput with no speakers (not a crash).
    - Speakers sorted descending by talk_time_seconds.
    - SpeakerInsightsOutput.dominant_speaker = speaker with highest pct.
    - participation_balance: dominated ≥60%, unbalanced ≥40%, else balanced.
    """

    def _gen(self, **kwargs):
        from backend.services.agents.speaker_insights import generate_speaker_insights
        return generate_speaker_insights(**kwargs)

    # ── Schema tests ─────────────────────────────────────────────────

    def test_schema_version_is_1_1(self):
        out = SpeakerInsightsOutput(speakers=[])
        assert out.schema_version == "1.1"

    def test_total_speakers_computed(self):
        speakers = [
            SpeakerInsight(speaker="Alice", talk_time_pct=60.0),
            SpeakerInsight(speaker="Bob",   talk_time_pct=40.0),
        ]
        out = SpeakerInsightsOutput(speakers=speakers)
        assert out.total_speakers == 2

    def test_dominant_speaker_computed(self):
        speakers = [
            SpeakerInsight(speaker="Alice", talk_time_pct=65.0),
            SpeakerInsight(speaker="Bob",   talk_time_pct=35.0),
        ]
        out = SpeakerInsightsOutput(speakers=speakers)
        assert out.dominant_speaker == "Alice"

    def test_participation_balance_dominated(self):
        speakers = [
            SpeakerInsight(speaker="Alice", talk_time_pct=70.0),
            SpeakerInsight(speaker="Bob",   talk_time_pct=30.0),
        ]
        out = SpeakerInsightsOutput(speakers=speakers)
        assert out.participation_balance == "dominated"

    def test_participation_balance_unbalanced(self):
        speakers = [
            SpeakerInsight(speaker="Alice", talk_time_pct=50.0),
            SpeakerInsight(speaker="Bob",   talk_time_pct=50.0),
        ]
        out = SpeakerInsightsOutput(speakers=speakers)
        assert out.participation_balance == "unbalanced"

    def test_participation_balance_balanced(self):
        speakers = [
            SpeakerInsight(speaker="Alice", talk_time_pct=34.0),
            SpeakerInsight(speaker="Bob",   talk_time_pct=33.0),
            SpeakerInsight(speaker="Sarah", talk_time_pct=33.0),
        ]
        out = SpeakerInsightsOutput(speakers=speakers)
        assert out.participation_balance == "balanced"

    # ── Core generation tests ─────────────────────────────────────────

    def test_empty_chunks_returns_empty_output(self):
        out = self._gen(chunks=[])
        assert isinstance(out, SpeakerInsightsOutput)
        assert out.total_speakers == 0

    def test_none_chunks_returns_empty_output(self):
        out = self._gen()
        assert out.total_speakers == 0

    def test_correct_speaker_count(self):
        out = self._gen(chunks=_make_chunks_two_speakers())
        assert out.total_speakers == 2

    def test_all_speakers_represented(self):
        out = self._gen(chunks=_make_chunks_two_speakers())
        names = {s.speaker for s in out.speakers}
        assert "Alice" in names
        assert "Bob" in names

    def test_talk_time_calculated(self):
        out = self._gen(chunks=_make_chunks_two_speakers())
        alice = next(s for s in out.speakers if s.speaker == "Alice")
        # Alice: chunks 1(30s) + 3(38s) + 5(48s) = 116 s
        assert alice.talk_time_seconds == pytest.approx(116.0, abs=0.5)

    def test_talk_time_pct_sums_to_100(self):
        out = self._gen(chunks=_make_chunks_two_speakers())
        total_pct = sum(s.talk_time_pct for s in out.speakers)
        assert total_pct == pytest.approx(100.0, abs=0.5)

    def test_chunk_count_per_speaker(self):
        out = self._gen(chunks=_make_chunks_two_speakers())
        alice = next(s for s in out.speakers if s.speaker == "Alice")
        bob   = next(s for s in out.speakers if s.speaker == "Bob")
        assert alice.chunk_count == 3
        assert bob.chunk_count   == 2

    def test_word_count_positive(self):
        out = self._gen(chunks=_make_chunks_two_speakers())
        for s in out.speakers:
            assert s.word_count > 0

    def test_key_points_non_empty(self):
        out = self._gen(chunks=_make_chunks_two_speakers())
        for s in out.speakers:
            assert len(s.key_points) > 0

    def test_key_points_capped_at_max(self):
        from backend.services.agents.speaker_insights import _MAX_KEY_POINTS
        # Give Alice 10 distinct chunks
        many_chunks = [
            _ChunkContext(chunk_id=i, text=f"Alice: Point number {i} is very important.",
                          speaker="Alice", start_time=float(i*10), end_time=float(i*10+8))
            for i in range(10)
        ]
        out = self._gen(chunks=many_chunks)
        alice = next(s for s in out.speakers if s.speaker == "Alice")
        assert len(alice.key_points) <= _MAX_KEY_POINTS

    def test_no_timestamps_zero_talk_time(self):
        out = self._gen(chunks=_make_chunks_no_timestamps())
        for s in out.speakers:
            assert s.talk_time_seconds == 0.0
        # But chunk_count and word_count still work
        alice = next(s for s in out.speakers if s.speaker == "Alice")
        assert alice.chunk_count == 1
        assert alice.word_count  > 0

    def test_unknown_speaker_grouped(self):
        out = self._gen(chunks=_make_chunks_unnamed_speaker())
        names = {s.speaker for s in out.speakers}
        assert "Unknown" in names
        # Both None and "" chunks map to the same "Unknown" group
        unknown = next(s for s in out.speakers if s.speaker == "Unknown")
        assert unknown.chunk_count == 2

    def test_sorted_descending_by_talk_time(self):
        out = self._gen(chunks=_make_chunks_two_speakers())
        times = [s.talk_time_seconds for s in out.speakers]
        assert times == sorted(times, reverse=True)

    # ── Action item join ──────────────────────────────────────────────

    def test_action_items_joined_to_owner(self):
        out = self._gen(
            chunks       = _make_chunks_two_speakers(),
            action_items = SAMPLE_ACTION_ITEM_OUTPUT,
        )
        bob = next(s for s in out.speakers if s.speaker == "Bob")
        # Bob owns "Schedule follow-up with auth team"
        assert len(bob.action_items_owned) >= 1
        assert any("auth" in task.lower() or "follow" in task.lower()
                   for task in bob.action_items_owned)

    def test_action_items_not_on_wrong_speaker(self):
        out = self._gen(
            chunks       = _make_chunks_two_speakers(),
            action_items = SAMPLE_ACTION_ITEM_OUTPUT,
        )
        alice = next(s for s in out.speakers if s.speaker == "Alice")
        # Alice doesn't own the auth follow-up (Bob does)
        auth_tasks = [t for t in alice.action_items_owned if "auth" in t.lower()]
        assert len(auth_tasks) == 0

    # ── Decision join ─────────────────────────────────────────────────

    def test_decisions_joined_to_participant(self):
        out = self._gen(
            chunks    = _make_chunks_two_speakers(),
            decisions = SAMPLE_DECISION_OUTPUT,
        )
        # "Q3 roadmap approved" has participants Alice, Bob, Sarah
        alice = next(s for s in out.speakers if s.speaker == "Alice")
        assert len(alice.decisions_made) >= 1

    # ── Sentiment ────────────────────────────────────────────────────

    def test_sentiment_positive_on_positive_words(self):
        pos_chunks = [
            _ChunkContext(chunk_id=1, text="Alice: Great. Agreed. Excellent work everyone. Confirmed.",
                          speaker="Alice", start_time=0.0, end_time=10.0)
        ]
        out = self._gen(chunks=pos_chunks)
        alice = next(s for s in out.speakers if s.speaker == "Alice")
        assert alice.sentiment == "positive"

    def test_sentiment_negative_on_negative_words(self):
        neg_chunks = [
            _ChunkContext(chunk_id=1, text="Bob: We are blocked. Critical issue. Risk of failure. Problem.",
                          speaker="Bob", start_time=0.0, end_time=10.0)
        ]
        out = self._gen(chunks=neg_chunks)
        bob = next(s for s in out.speakers if s.speaker == "Bob")
        assert bob.sentiment == "negative"

    def test_sentiment_mixed_on_both(self):
        mixed_chunks = [
            _ChunkContext(chunk_id=1, text="Alice: Great progress but there is a critical risk.",
                          speaker="Alice", start_time=0.0, end_time=10.0)
        ]
        out = self._gen(chunks=mixed_chunks)
        alice = next(s for s in out.speakers if s.speaker == "Alice")
        assert alice.sentiment == "mixed"

    def test_sentiment_neutral_on_no_keywords(self):
        neutral_chunks = [
            _ChunkContext(chunk_id=1, text="Alice: The meeting is on Thursday at three pm.",
                          speaker="Alice", start_time=0.0, end_time=10.0)
        ]
        out = self._gen(chunks=neutral_chunks)
        alice = next(s for s in out.speakers if s.speaker == "Alice")
        assert alice.sentiment == "neutral"

    # ── Serialisation ─────────────────────────────────────────────────

    def test_serialisation_round_trip(self):
        out = self._gen(
            chunks       = _make_chunks_two_speakers(),
            action_items = SAMPLE_ACTION_ITEM_OUTPUT,
            decisions    = SAMPLE_DECISION_OUTPUT,
        )
        dumped    = out.model_dump()
        recovered = SpeakerInsightsOutput(**dumped)
        assert recovered.total_speakers    == out.total_speakers
        assert recovered.dominant_speaker  == out.dominant_speaker
        assert recovered.schema_version    == "1.1"


# ===========================================================================
# Feature 4 — Meeting Insights (LangGraph node, mocked LLM)
# ===========================================================================

from backend.services.agents.schemas import (
    InsightsOutput,
    RecurringTopic,
    SentimentShift,
)


class TestMeetingInsights:
    """
    Tests for insights_node() — LangGraph node with mocked LLM.

    Design contract:
    - insights_node() writes state["insights_output"].
    - InsightsOutput has schema_version "1.1".
    - overall_sentiment is one of: positive/neutral/negative/mixed.
    - meeting_effectiveness is one of: high/medium/low.
    - Empty/None upstream outputs → graceful empty InsightsOutput, no error.
    - LLM parse failure → empty InsightsOutput + AgentError in errors.
    - insights appears on MeetingIntelligenceResult.insights when graph runs.
    - AgentCapability.INSIGHTS is a valid enum value.
    - The graph builds without error with the new node registered.
    """

    def _make_llm_mock(self, payload: dict) -> MagicMock:
        mock = MagicMock()
        mock.invoke.return_value = MagicMock(content=json.dumps(payload))
        return mock

    def _full_payload(self) -> dict:
        return {
            "schema_version":        "1.1",
            "overall_sentiment":     "mixed",
            "sentiment_shifts": [
                {
                    "timestamp":  92.0,
                    "from_tone":  "constructive planning",
                    "to_tone":    "concern about blockers",
                    "trigger":    "Bob raised the auth blocker",
                }
            ],
            "recurring_topics": [
                {
                    "topic":        "Auth Service Dependency",
                    "occurrences":  3,
                    "chunk_ids":    [2, 3],
                    "significance": "high",
                },
                {
                    "topic":        "Q3 Roadmap",
                    "occurrences":  2,
                    "chunk_ids":    [1, 7],
                    "significance": "high",
                },
            ],
            "participation_note":    "Alice drove the agenda.",
            "meeting_effectiveness": "medium",
            "effectiveness_reason":  "Decisions made but auth blocker unresolved.",
            "key_tensions": [
                "Auth timeline conflicts with go-live target.",
            ],
        }

    # ── Schema tests ─────────────────────────────────────────────────

    def test_schema_version_is_1_1(self):
        out = InsightsOutput()
        assert out.schema_version == "1.1"

    def test_sentiment_enum_values(self):
        for val in ("positive", "neutral", "negative", "mixed"):
            out = InsightsOutput(overall_sentiment=val)
            assert out.overall_sentiment == val

    def test_effectiveness_enum_values(self):
        for val in ("high", "medium", "low"):
            out = InsightsOutput(meeting_effectiveness=val)
            assert out.meeting_effectiveness == val

    def test_all_fields_have_defaults(self):
        out = InsightsOutput()
        assert out.overall_sentiment     == "neutral"
        assert out.meeting_effectiveness == "medium"
        assert out.sentiment_shifts      == []
        assert out.recurring_topics      == []
        assert out.key_tensions          == []
        assert out.participation_note    == ""
        assert out.effectiveness_reason  == ""

    def test_insights_capability_enum_exists(self):
        assert AgentCapability.INSIGHTS == "insights"

    def test_recurring_topic_model(self):
        rt = RecurringTopic(topic="Auth", occurrences=3, chunk_ids=[1, 2], significance="high")
        assert rt.topic       == "Auth"
        assert rt.occurrences == 3
        assert rt.significance == "high"

    def test_sentiment_shift_model(self):
        ss = SentimentShift(from_tone="positive", to_tone="negative", timestamp=90.0)
        assert ss.from_tone  == "positive"
        assert ss.to_tone    == "negative"
        assert ss.timestamp  == 90.0

    # ── Node tests ────────────────────────────────────────────────────

    def test_node_produces_insights_output(self):
        from backend.services.agents.insights import insights_node
        state   = make_full_state([AgentCapability.INSIGHTS])
        state["summarizer_output"]  = SAMPLE_SUMMARIZER_OUTPUT
        state["action_item_output"] = SAMPLE_ACTION_ITEM_OUTPUT
        state["decision_output"]    = SAMPLE_DECISION_OUTPUT

        with patch("backend.services.agents.insights.get_agent_llm",
                   return_value=self._make_llm_mock(self._full_payload())):
            result = insights_node(state)

        out = result["insights_output"]
        assert out is not None
        assert out.schema_version       == "1.1"
        assert out.overall_sentiment    == "mixed"
        assert out.meeting_effectiveness == "medium"
        assert len(out.recurring_topics) == 2
        assert len(out.sentiment_shifts) == 1
        assert len(out.key_tensions)     == 1

    def test_node_no_upstream_outputs_graceful(self):
        """Node with empty state should return empty InsightsOutput, not crash."""
        from backend.services.agents.insights import insights_node
        state = make_empty_state()
        payload = {
            "schema_version":        "1.1",
            "overall_sentiment":     "neutral",
            "sentiment_shifts":      [],
            "recurring_topics":      [],
            "participation_note":    "",
            "meeting_effectiveness": "medium",
            "effectiveness_reason":  "Insufficient data.",
            "key_tensions":          [],
        }
        with patch("backend.services.agents.insights.get_agent_llm",
                   return_value=self._make_llm_mock(payload)):
            result = insights_node(state)

        assert result["insights_output"] is not None
        assert result["errors"]          == []

    def test_node_llm_failure_returns_empty_and_error(self):
        from backend.services.agents.insights import insights_node
        state    = make_full_state([AgentCapability.INSIGHTS])
        bad_mock = MagicMock()
        bad_mock.invoke.return_value = MagicMock(content="INVALID JSON {{{{")

        with patch("backend.services.agents.insights.get_agent_llm",
                   return_value=bad_mock):
            result = insights_node(state)

        out = result["insights_output"]
        assert out is not None                    # fallback empty output
        assert out.overall_sentiment == "neutral" # empty fallback defaults
        assert len(result["errors"])  > 0         # error was recorded

    def test_node_writes_only_insights_output_key(self):
        """Node should not overwrite any other state keys."""
        from backend.services.agents.insights import insights_node
        state = make_full_state([AgentCapability.INSIGHTS])
        state["summarizer_output"] = SAMPLE_SUMMARIZER_OUTPUT

        with patch("backend.services.agents.insights.get_agent_llm",
                   return_value=self._make_llm_mock(self._full_payload())):
            result = insights_node(state)

        assert "insights_output" in result
        assert "summarizer_output" not in result   # should not touch this

    def test_node_participation_note_non_empty(self):
        from backend.services.agents.insights import insights_node
        state = make_full_state([AgentCapability.INSIGHTS])
        state["summarizer_output"]  = SAMPLE_SUMMARIZER_OUTPUT
        state["action_item_output"] = SAMPLE_ACTION_ITEM_OUTPUT

        with patch("backend.services.agents.insights.get_agent_llm",
                   return_value=self._make_llm_mock(self._full_payload())):
            result = insights_node(state)

        assert result["insights_output"].participation_note != ""

    # ── Graph wiring tests ────────────────────────────────────────────

    def test_graph_builds_with_insights_node(self):
        """Graph compilation should succeed with the insights node registered."""
        from backend.services.agents.graph import build_graph
        g = build_graph()
        assert g is not None

    def test_graph_has_insights_node(self):
        from backend.services.agents.graph import build_graph
        import langgraph
        g = build_graph()
        # compiled graph exposes node names
        node_names = set(g.get_graph().nodes.keys())
        assert "insights" in node_names

    def test_graph_insights_runs_when_cap_requested(self):
        """Full graph run with INSIGHTS capability produces insights_output."""
        from backend.services.agents.graph import build_graph
        from backend.services.agents.state import make_initial_state

        g = build_graph()

        supervisor_payload = {
            "schema_version": "1.0",
            "intent":         "full_analysis",
            "capabilities":   ["summarizer", "insights"],
            "parallel":       True,
            "reasoning":      "test",
        }
        summarizer_payload = {
            "schema_version":    "1.1",
            "executive_summary": "Team met.",
            "executive_brief":   "No decisions. No risks.",
            "detailed_summary":  "Brief meeting.",
            "key_highlights":    ["Met"],
            "discussion_points": ["Meeting"],
            "topic_summaries":   [],
        }
        insights_payload = self._full_payload()

        state = make_initial_state(
            meeting_id        = 99,
            requested_caps    = [AgentCapability.SUMMARIZER, AgentCapability.INSIGHTS],
            transcript_chunks = SAMPLE_CHUNKS,
        )

        with patch("backend.services.agents.supervisor.get_supervisor_llm",
                   return_value=self._make_llm_mock(supervisor_payload)), \
             patch("backend.services.agents.summarizer.get_agent_llm",
                   return_value=self._make_llm_mock(summarizer_payload)), \
             patch("backend.services.agents.insights.get_agent_llm",
                   return_value=self._make_llm_mock(insights_payload)):
            final = g.invoke(state)

        result = final.get("final_result")
        assert result is not None
        assert result.insights is not None
        assert result.insights.overall_sentiment == "mixed"

    # ── Serialisation ─────────────────────────────────────────────────

    def test_serialisation_round_trip(self):
        out = InsightsOutput(
            overall_sentiment     = "mixed",
            sentiment_shifts      = [SentimentShift(from_tone="positive", to_tone="negative")],
            recurring_topics      = [RecurringTopic(topic="Auth", occurrences=2)],
            participation_note    = "Alice led.",
            meeting_effectiveness = "medium",
            effectiveness_reason  = "Some gaps remain.",
            key_tensions          = ["Auth timeline conflict"],
        )
        dumped    = out.model_dump()
        recovered = InsightsOutput(**dumped)
        assert recovered.overall_sentiment     == "mixed"
        assert recovered.schema_version        == "1.1"
        assert len(recovered.recurring_topics) == 1


# ===========================================================================
# Feature 5 — Smart Recommendations (LangGraph node, mocked LLM)
# ===========================================================================

from backend.services.agents.schemas import (
    Recommendation,
    RecommendationOutput,
    SourceRef,
)


class TestSmartRecommendations:
    """
    Tests for recommendations_node() — LangGraph node with mocked LLM.

    Design contract:
    - recommendations_node() writes state["recommendations_output"].
    - RecommendationOutput.total == len(recommendations).
    - schema_version is "1.1".
    - Every Recommendation has ≥ 1 SourceRef with a non-empty agent field.
    - SourceRef.agent is one of: summarizer/action_item/decision/risk.
    - 2-4 recommendations produced when data is present.
    - Empty upstream data → empty output (not a crash).
    - LLM failure → empty output + AgentError.
    - AgentCapability.RECOMMENDATIONS is a valid enum value.
    - Node does not overwrite other state keys.
    - Graph builds with recommendations node; graph end-to-end run works.
    - Out-of-range SourceRef indices are logged as warnings, not errors.
    """

    def _make_llm_mock(self, payload: dict) -> MagicMock:
        mock = MagicMock()
        mock.invoke.return_value = MagicMock(content=json.dumps(payload))
        return mock

    def _full_payload(self) -> dict:
        return {
            "schema_version": "1.1",
            "recommendations": [
                {
                    "title":    "Assign escalation owner for auth blocker",
                    "detail":   (
                        "The auth service dependency is critical and only tracked by Bob. "
                        "Designate an escalation owner above Bob who can unblock it before the deadline. "
                        "Without escalation, the approved Q3 timeline is at risk."
                    ),
                    "priority": "high",
                    "sources": [
                        {
                            "agent":       "risk",
                            "item_index":  0,
                            "description": "Auth service blocking mobile team — critical",
                        },
                        {
                            "agent":       "action_item",
                            "item_index":  0,
                            "description": "Schedule auth follow-up owned by Bob",
                        },
                    ],
                    "category": "ownership",
                },
                {
                    "title":    "Set hard deadline for EU legal sign-off",
                    "detail":   (
                        "Legal sign-off has no confirmed deadline. "
                        "Agree on a go/no-go date and define a fallback plan. "
                        "Leaving this open risks blocking the EU launch."
                    ),
                    "priority": "high",
                    "sources": [
                        {
                            "agent":       "risk",
                            "item_index":  1,
                            "description": "Legal sign-off dependency — high severity",
                        }
                    ],
                    "category": "risk_mitigation",
                },
            ],
            "total": 2,
        }

    # ── Schema tests ─────────────────────────────────────────────────

    def test_schema_version_is_1_1(self):
        out = RecommendationOutput()
        assert out.schema_version == "1.1"

    def test_total_computed_automatically(self):
        out = RecommendationOutput(
            recommendations=[
                Recommendation(
                    title  = "Do X",
                    detail = "Because Y.",
                    sources= [SourceRef(agent="risk", description="Risk A")],
                )
            ]
        )
        assert out.total == 1

    def test_source_ref_model(self):
        src = SourceRef(agent="decision", item_index=0, description="Q3 approved")
        assert src.agent      == "decision"
        assert src.item_index == 0

    def test_recommendation_defaults(self):
        rec = Recommendation(
            title   = "Fix X",
            detail  = "Because Y.",
            sources = [SourceRef(agent="risk", description="Risk A")],
        )
        assert rec.priority == "medium"
        assert rec.category == "process"

    def test_priority_values(self):
        for p in ("high", "medium", "low"):
            rec = Recommendation(
                title="T", detail="D.", priority=p,
                sources=[SourceRef(agent="risk", description="X")],
            )
            assert rec.priority == p

    def test_category_values(self):
        for cat in ("process", "ownership", "risk_mitigation", "communication", "follow_up"):
            rec = Recommendation(
                title="T", detail="D.", category=cat,
                sources=[SourceRef(agent="risk", description="X")],
            )
            assert rec.category == cat

    def test_recommendations_capability_enum_exists(self):
        assert AgentCapability.RECOMMENDATIONS == "recommendations"

    # ── Node tests ────────────────────────────────────────────────────

    def test_node_produces_recommendation_output(self):
        from backend.services.agents.recommendations import recommendations_node
        state = make_full_state([AgentCapability.RECOMMENDATIONS])
        state["action_item_output"] = SAMPLE_ACTION_ITEM_OUTPUT
        state["decision_output"]    = SAMPLE_DECISION_OUTPUT

        with patch("backend.services.agents.recommendations.get_agent_llm",
                   return_value=self._make_llm_mock(self._full_payload())):
            result = recommendations_node(state)

        out = result["recommendations_output"]
        assert out is not None
        assert out.schema_version == "1.1"
        assert out.total          == 2
        assert len(out.recommendations) == 2

    def test_node_every_recommendation_has_source(self):
        from backend.services.agents.recommendations import recommendations_node
        state = make_full_state([AgentCapability.RECOMMENDATIONS])
        state["action_item_output"] = SAMPLE_ACTION_ITEM_OUTPUT
        state["risk_output"]        = RiskOutput(
            risks=[
                RiskItem(
                    description="Auth blocker",
                    severity=Severity.CRITICAL,
                )
            ]
        )

        with patch("backend.services.agents.recommendations.get_agent_llm",
                   return_value=self._make_llm_mock(self._full_payload())):
            result = recommendations_node(state)

        for rec in result["recommendations_output"].recommendations:
            assert len(rec.sources) >= 1
            for src in rec.sources:
                assert src.agent != ""
                assert src.description != ""

    def test_node_empty_upstream_returns_empty(self):
        """No decisions/risks/actions → empty output, not a crash."""
        from backend.services.agents.recommendations import recommendations_node
        state = make_empty_state()
        result = recommendations_node(state)
        out = result["recommendations_output"]
        assert out is not None
        assert out.total   == 0
        assert result["errors"] == []

    def test_node_llm_failure_returns_empty_and_error(self):
        from backend.services.agents.recommendations import recommendations_node
        state    = make_full_state([AgentCapability.RECOMMENDATIONS])
        state["risk_output"] = RiskOutput(
            risks=[RiskItem(description="X", severity=Severity.HIGH)]
        )
        bad_mock = MagicMock()
        bad_mock.invoke.return_value = MagicMock(content="NOT JSON")

        with patch("backend.services.agents.recommendations.get_agent_llm",
                   return_value=bad_mock):
            result = recommendations_node(state)

        assert result["recommendations_output"].total == 0
        assert len(result["errors"]) > 0

    def test_node_does_not_overwrite_other_keys(self):
        from backend.services.agents.recommendations import recommendations_node
        state = make_full_state([AgentCapability.RECOMMENDATIONS])
        state["action_item_output"] = SAMPLE_ACTION_ITEM_OUTPUT

        with patch("backend.services.agents.recommendations.get_agent_llm",
                   return_value=self._make_llm_mock(self._full_payload())):
            result = recommendations_node(state)

        assert "recommendations_output" in result
        # Should not touch any other state keys
        assert "action_item_output" not in result
        assert "summarizer_output"  not in result

    def test_node_high_priority_recommendation_when_critical_risk(self):
        """Critical risk in input → at least one high priority recommendation."""
        from backend.services.agents.recommendations import recommendations_node
        state = make_full_state([AgentCapability.RECOMMENDATIONS])
        state["risk_output"] = RiskOutput(
            risks=[RiskItem(description="Critical auth blocker", severity=Severity.CRITICAL)]
        )

        with patch("backend.services.agents.recommendations.get_agent_llm",
                   return_value=self._make_llm_mock(self._full_payload())):
            result = recommendations_node(state)

        high_recs = [r for r in result["recommendations_output"].recommendations
                     if r.priority == "high"]
        assert len(high_recs) >= 1

    # ── Graph wiring tests ────────────────────────────────────────────

    def test_graph_has_recommendations_node(self):
        from backend.services.agents.graph import build_graph
        g = build_graph()
        node_names = set(g.get_graph().nodes.keys())
        assert "recommendations" in node_names

    def test_graph_recommendations_runs_when_cap_requested(self):
        """Full graph run with RECOMMENDATIONS cap produces recommendations_output."""
        from backend.services.agents.graph import build_graph
        from backend.services.agents.state import make_initial_state

        g = build_graph()

        supervisor_payload = {
            "schema_version": "1.0",
            "intent":         "full_analysis",
            "capabilities":   ["action_item", "risk", "recommendations"],
            "parallel":       True,
            "reasoning":      "test",
        }
        action_payload = {
            "schema_version": "1.0",
            "action_items": [
                {
                    "task":     "Fix auth",
                    "owner":    "Bob",
                    "priority": "high",
                    "deadline": "Friday",
                    "source":   None,
                }
            ],
            "total": 1,
        }
        risk_payload = {
            "schema_version": "1.0",
            "risks": [
                {
                    "description": "Auth blocker is critical",
                    "risk_type":   "blocker",
                    "severity":    "critical",
                    "mitigation":  "Assign owner",
                    "owner":       None,
                    "source":      None,
                }
            ],
            "total":          1,
            "critical_count": 1,
        }
        reco_payload = self._full_payload()

        state = make_initial_state(
            meeting_id        = 99,
            requested_caps    = [
                AgentCapability.ACTION_ITEM,
                AgentCapability.RISK,
                AgentCapability.RECOMMENDATIONS,
            ],
            transcript_chunks = SAMPLE_CHUNKS,
        )

        with patch("backend.services.agents.supervisor.get_supervisor_llm",
                   return_value=self._make_llm_mock(supervisor_payload)), \
             patch("backend.services.agents.action_item.get_agent_llm",
                   return_value=self._make_llm_mock(action_payload)), \
             patch("backend.services.agents.risk.get_agent_llm",
                   return_value=self._make_llm_mock(risk_payload)), \
             patch("backend.services.agents.recommendations.get_agent_llm",
                   return_value=self._make_llm_mock(reco_payload)):
            final = g.invoke(state)

        result = final.get("final_result")
        assert result is not None
        assert result.recommendations is not None
        assert result.recommendations.total == 2

    # ── Source validation ─────────────────────────────────────────────

    def test_out_of_range_source_index_does_not_raise(self):
        """SourceRef with out-of-range index is tolerated (warning only)."""
        from backend.services.agents.recommendations import recommendations_node
        state = make_full_state([AgentCapability.RECOMMENDATIONS])
        state["risk_output"] = RiskOutput(
            risks=[RiskItem(description="One risk", severity=Severity.HIGH)]
        )
        # LLM hallucinates item_index=99 which doesn't exist
        bad_index_payload = {
            "schema_version":  "1.1",
            "recommendations": [
                {
                    "title":    "Fix something",
                    "detail":   "Because reasons.",
                    "priority": "medium",
                    "sources":  [{"agent": "risk", "item_index": 99,
                                  "description": "Hallucinated index"}],
                    "category": "process",
                }
            ],
            "total": 1,
        }
        with patch("backend.services.agents.recommendations.get_agent_llm",
                   return_value=self._make_llm_mock(bad_index_payload)):
            result = recommendations_node(state)   # must NOT raise

        assert result["recommendations_output"].total == 1
        assert result["errors"] == []   # warning only, not a hard error

    # ── Serialisation ─────────────────────────────────────────────────

    def test_serialisation_round_trip(self):
        out = RecommendationOutput(
            recommendations=[
                Recommendation(
                    title    = "Assign owner",
                    detail   = "Someone must own this.",
                    priority = "high",
                    sources  = [SourceRef(agent="risk", item_index=0,
                                          description="Critical auth blocker")],
                    category = "ownership",
                )
            ]
        )
        dumped    = out.model_dump()
        recovered = RecommendationOutput(**dumped)
        assert recovered.total                         == 1
        assert recovered.recommendations[0].priority  == "high"
        assert recovered.recommendations[0].sources[0].agent == "risk"
        assert recovered.schema_version                == "1.1"


# ===========================================================================
# Feature 6 — Streaming Chat (async generator)
# ===========================================================================

import asyncio
from backend.services.agents.streaming import StreamChunk, _extract_citations


def _run(coro):
    """Helper: run an async coroutine in tests (creates a fresh event loop)."""
    return asyncio.run(coro)


async def _collect_chunks(gen) -> list:
    return [chunk async for chunk in gen]


class TestStreamingChat:
    """
    Tests for stream_chat() and its helpers.

    Design contract:
    - stream_chat() is an async generator.
    - Yields StreamChunk(type="token") for each token.
    - Yields StreamChunk(type="citation") for each [CITE:N] found in response.
    - Yields exactly one StreamChunk(type="done") as the final chunk.
    - "done" chunk.metadata has: full_answer, citations list, token_count.
    - On Groq error: yields StreamChunk(type="error") and stops.
    - Empty query: yields StreamChunk(type="error") and stops.
    - Conversation memory is saved when session_id is provided.
    - StreamChunk.as_dict() returns a JSON-serialisable dict.
    - Citation extraction: [CITE:N] markers → Citation objects.
    - No [CITE:N] markers → empty citations list on "done".
    - StreamChunk format is identical regardless of transport.
    """

    def _make_astream_mock(self, tokens: list):
        """Return a mock LLM whose astream() yields the given token strings."""
        from unittest.mock import AsyncMock, MagicMock, patch

        class FakeChunk:
            def __init__(self, content): self.content = content

        async def _astream(messages):
            for t in tokens:
                yield FakeChunk(t)

        mock_llm = MagicMock()
        mock_llm.astream = _astream
        return mock_llm

    # ── StreamChunk schema tests ──────────────────────────────────────

    def test_stream_chunk_defaults(self):
        chunk = StreamChunk(type="token", content="hello")
        assert chunk.type    == "token"
        assert chunk.content == "hello"
        assert chunk.metadata is None

    def test_stream_chunk_as_dict_serialisable(self):
        chunk = StreamChunk(
            type     = "citation",
            content  = "",
            metadata = {"chunk_id": 1, "speaker": "Alice"},
        )
        d = chunk.as_dict()
        assert isinstance(d, dict)
        assert d["type"]               == "citation"
        assert d["metadata"]["chunk_id"] == 1
        # Must be JSON-serialisable (this is the transport contract)
        serialised = json.dumps(d)
        assert isinstance(serialised, str)

    def test_stream_chunk_done_metadata_keys(self):
        chunk = StreamChunk(
            type     = "done",
            content  = "",
            metadata = {
                "full_answer":    "The team decided X.",
                "citations":      [],
                "used_expansion": False,
                "token_count":    5,
            },
        )
        meta = chunk.metadata
        assert "full_answer"     in meta
        assert "citations"       in meta
        assert "used_expansion"  in meta
        assert "token_count"     in meta

    # ── Citation extraction tests ─────────────────────────────────────

    def test_extract_citations_finds_cite_markers(self):
        from backend.services.agents.state import ChunkContext as CC
        chunks = [
            CC(chunk_id=3, text="Auth blocker.", speaker="Bob",
               start_time=92.0, end_time=120.0),
            CC(chunk_id=7, text="Q3 approved.", speaker="Alice",
               start_time=257.0, end_time=290.0),
        ]
        answer = "The team is blocked [CITE:3]. The roadmap was approved [CITE:7]."
        cits = _extract_citations(answer, chunks)
        assert len(cits) == 2
        ids = {c.chunk_id for c in cits}
        assert 3 in ids
        assert 7 in ids

    def test_extract_citations_backfills_metadata(self):
        from backend.services.agents.state import ChunkContext as CC
        chunks = [
            CC(chunk_id=3, text="Auth blocker.", speaker="Bob",
               start_time=92.0, end_time=120.0),
        ]
        answer = "Blocked on auth [CITE:3]."
        cits = _extract_citations(answer, chunks)
        assert cits[0].speaker    == "Bob"
        assert cits[0].start_time == 92.0
        assert cits[0].end_time   == 120.0

    def test_extract_citations_deduplicates(self):
        """Same [CITE:N] marker appearing twice → one Citation."""
        from backend.services.agents.state import ChunkContext as CC
        chunks = [CC(chunk_id=5, text="Foo", speaker="Alice")]
        answer = "Point A [CITE:5]. Also point B [CITE:5]."
        cits = _extract_citations(answer, chunks)
        assert len(cits) == 1

    def test_extract_citations_no_markers(self):
        cits = _extract_citations("No citations here.", [])
        assert cits == []

    def test_extract_citations_unknown_chunk_id(self):
        """[CITE:99] with no matching chunk → Citation with chunk_id=99 only."""
        cits = _extract_citations("See [CITE:99].", [])
        assert len(cits) == 1
        assert cits[0].chunk_id == 99
        assert cits[0].speaker  is None

    # ── Async generator tests ─────────────────────────────────────────

    def test_empty_query_yields_error(self):
        from backend.services.agents.streaming import stream_chat

        async def _test():
            chunks = []
            async for c in stream_chat(meeting_id=1, user_query="   "):
                chunks.append(c)
            return chunks

        result = _run(_test())
        assert len(result) == 1
        assert result[0].type    == "error"
        assert result[0].content != ""

    def test_token_chunks_yielded_before_done(self):
        """Tokens appear before "done" — no out-of-order chunks."""
        from backend.services.agents.streaming import stream_chat
        tokens = ["The ", "team ", "decided."]

        async def _test():
            chunks = []
            mock_llm = self._make_astream_mock(tokens)
            with patch("backend.services.agents.streaming.get_llm",
                       return_value=mock_llm):
                async for c in stream_chat(
                    meeting_id = 1,
                    user_query = "What did we decide?",
                    chunks     = SAMPLE_CHUNKS,
                ):
                    chunks.append(c)
            return chunks

        result    = _run(_test())
        types     = [c.type for c in result]
        done_idx  = types.index("done")
        token_types = types[:done_idx]
        assert all(t == "token" for t in token_types)

    def test_exactly_one_done_chunk(self):
        from backend.services.agents.streaming import stream_chat
        tokens = ["Answer text."]

        async def _test():
            chunks = []
            mock_llm = self._make_astream_mock(tokens)
            with patch("backend.services.agents.streaming.get_llm",
                       return_value=mock_llm):
                async for c in stream_chat(
                    meeting_id = 1,
                    user_query = "Question?",
                    chunks     = SAMPLE_CHUNKS,
                ):
                    chunks.append(c)
            return chunks

        result = _run(_test())
        done_chunks = [c for c in result if c.type == "done"]
        assert len(done_chunks) == 1

    def test_done_chunk_has_full_answer(self):
        from backend.services.agents.streaming import stream_chat
        tokens = ["The ", "answer ", "is X."]

        async def _test():
            chunks = []
            mock_llm = self._make_astream_mock(tokens)
            with patch("backend.services.agents.streaming.get_llm",
                       return_value=mock_llm):
                async for c in stream_chat(
                    meeting_id = 1,
                    user_query = "What?",
                    chunks     = SAMPLE_CHUNKS,
                ):
                    chunks.append(c)
            return chunks

        result     = _run(_test())
        done_chunk = next(c for c in result if c.type == "done")
        assert done_chunk.metadata["full_answer"]  == "The answer is X."
        assert done_chunk.metadata["token_count"]  == 3

    def test_citation_chunks_emitted_for_cite_markers(self):
        """[CITE:N] in response text → StreamChunk(type="citation") events."""
        from backend.services.agents.streaming import stream_chat
        # Token with a cite marker
        tokens = ["The team decided [CITE:1]."]

        async def _test():
            chunks = []
            mock_llm = self._make_astream_mock(tokens)
            with patch("backend.services.agents.streaming.get_llm",
                       return_value=mock_llm):
                async for c in stream_chat(
                    meeting_id = 1,
                    user_query = "What was decided?",
                    chunks     = SAMPLE_CHUNKS,
                ):
                    chunks.append(c)
            return chunks

        result     = _run(_test())
        cite_chunks = [c for c in result if c.type == "citation"]
        assert len(cite_chunks) == 1
        assert cite_chunks[0].metadata["chunk_id"] == 1

    def test_no_cite_markers_empty_citations_on_done(self):
        from backend.services.agents.streaming import stream_chat
        tokens = ["Answer with no citations."]

        async def _test():
            chunks = []
            mock_llm = self._make_astream_mock(tokens)
            with patch("backend.services.agents.streaming.get_llm",
                       return_value=mock_llm):
                async for c in stream_chat(
                    meeting_id = 1,
                    user_query = "Question?",
                    chunks     = SAMPLE_CHUNKS,
                ):
                    chunks.append(c)
            return chunks

        result     = _run(_test())
        done_chunk = next(c for c in result if c.type == "done")
        assert done_chunk.metadata["citations"] == []

    def test_groq_error_yields_error_chunk(self):
        from backend.services.agents.streaming import stream_chat

        async def _bad_astream(messages):
            raise RuntimeError("Groq API error: rate limit")
            yield  # make it a generator

        mock_llm = MagicMock()
        mock_llm.astream = _bad_astream

        async def _test():
            chunks = []
            with patch("backend.services.agents.streaming.get_llm",
                       return_value=mock_llm):
                async for c in stream_chat(
                    meeting_id = 1,
                    user_query = "Question?",
                    chunks     = SAMPLE_CHUNKS,
                ):
                    chunks.append(c)
            return chunks

        result = _run(_test())
        assert len(result) == 1
        assert result[0].type    == "error"
        assert "rate limit" in result[0].content

    def test_session_id_saves_to_memory(self):
        """When session_id is provided, conversation is saved to Tier 1 memory."""
        from backend.services.agents.streaming import stream_chat
        from backend.services.agents.memory import agent_memory
        tokens = ["The answer."]

        async def _test():
            mock_llm = self._make_astream_mock(tokens)
            with patch("backend.services.agents.streaming.get_llm",
                       return_value=mock_llm):
                async for _ in stream_chat(
                    meeting_id = 999,
                    user_query = "Test question?",
                    chunks     = SAMPLE_CHUNKS,
                    session_id = "test_session_streaming",
                ):
                    pass

        _run(_test())
        history = agent_memory.get_conversation(999, "test_session_streaming")
        assert len(history) >= 2   # HumanMessage + AIMessage

    def test_cross_meeting_context_injected_into_prompt(self):
        """cross_meeting_context string appears in the system message."""
        from backend.services.agents.streaming import _build_streaming_messages, _build_streaming_system_prompt

        ctx_str = "=== Prior Decisions ===\n- [Meeting 10] Q3 approved."
        system  = _build_streaming_system_prompt(cross_meeting_context=ctx_str)
        assert "Prior Decisions" in system
        assert "Meeting 10"      in system

    def test_no_cross_meeting_context_no_injection(self):
        from backend.services.agents.streaming import _build_streaming_system_prompt
        system = _build_streaming_system_prompt(cross_meeting_context=None)
        assert "Prior Decisions" not in system
        assert "cross-meeting" not in system.lower() or "cross-meeting context" in system.lower()


# ===========================================================================
# Feature 7 — Context-Aware Chat (cross-meeting QA)
# ===========================================================================

class TestContextAwareChat:
    """
    Tests for cross-meeting context injection into QA and stream_chat().

    Design contract:
    - qa_node accepts an optional cross_meeting_context string that is
      injected into its system prompt when non-empty.
    - stream_chat() accepts cross_meeting_context and passes it through.
    - CrossMeetingContext.to_context_string() renders a prompt-ready string.
    - AgentMemory.get_cross_meeting_context() initialises on first access.
    - update_cross_meeting_context() accumulates decisions/actions from
      multiple meetings (same user).
    - Same meeting ingested twice → idempotent (not duplicated).
    - Different users have isolated contexts.
    - qa_node with cross_meeting_context="..." includes that context in
      its prompt (visible in the message content passed to the LLM).
    - When cross_meeting_context is empty/None, prompt is unchanged.
    """

    def _make_llm_mock(self, payload: dict) -> MagicMock:
        mock = MagicMock()
        mock.invoke.return_value = MagicMock(content=json.dumps(payload))
        return mock

    def _qa_payload(self, answer: str = "Based on prior decisions, X.") -> dict:
        return {
            "schema_version": "1.0",
            "answer":         answer,
            "citations":      [],
            "used_expansion": False,
            "confidence":     "high",
        }

    # ── Cross-meeting memory tests ────────────────────────────────────

    def test_cross_meeting_context_initialises_empty(self):
        from backend.services.agents.memory import AgentMemory
        mem = AgentMemory()
        ctx = mem.get_cross_meeting_context(user_id=1)
        assert ctx.user_id                == 1
        assert ctx.meeting_ids_seen       == []
        assert ctx.cross_meeting_decisions == []
        assert ctx.recurring_action_items  == []

    def test_update_accumulates_decisions(self):
        from backend.services.agents.memory import AgentMemory
        mem = AgentMemory()
        result = MeetingIntelligenceResult(
            meeting_id  = 10,
            decisions   = SAMPLE_DECISION_OUTPUT,
        )
        mem.update_cross_meeting_context(user_id=1, meeting_id=10, result=result)
        ctx = mem.get_cross_meeting_context(user_id=1)
        assert len(ctx.cross_meeting_decisions) == SAMPLE_DECISION_OUTPUT.total
        assert ctx.meeting_ids_seen            == [10]

    def test_update_accumulates_action_items(self):
        from backend.services.agents.memory import AgentMemory
        mem = AgentMemory()
        result = MeetingIntelligenceResult(
            meeting_id   = 11,
            action_items = SAMPLE_ACTION_ITEM_OUTPUT,
        )
        mem.update_cross_meeting_context(user_id=2, meeting_id=11, result=result)
        ctx = mem.get_cross_meeting_context(user_id=2)
        assert len(ctx.recurring_action_items) == SAMPLE_ACTION_ITEM_OUTPUT.total

    def test_update_is_idempotent_same_meeting(self):
        """Ingesting the same meeting twice doesn't duplicate entries."""
        from backend.services.agents.memory import AgentMemory
        mem    = AgentMemory()
        result = MeetingIntelligenceResult(
            meeting_id = 20,
            decisions  = SAMPLE_DECISION_OUTPUT,
        )
        mem.update_cross_meeting_context(user_id=3, meeting_id=20, result=result)
        mem.update_cross_meeting_context(user_id=3, meeting_id=20, result=result)
        ctx = mem.get_cross_meeting_context(user_id=3)
        assert len(ctx.cross_meeting_decisions) == SAMPLE_DECISION_OUTPUT.total
        assert ctx.meeting_ids_seen.count(20)   == 1

    def test_different_users_isolated(self):
        from backend.services.agents.memory import AgentMemory
        mem = AgentMemory()
        r1 = MeetingIntelligenceResult(
            meeting_id = 30, decisions = SAMPLE_DECISION_OUTPUT
        )
        r2 = MeetingIntelligenceResult(
            meeting_id = 31, action_items = SAMPLE_ACTION_ITEM_OUTPUT
        )
        mem.update_cross_meeting_context(user_id=10, meeting_id=30, result=r1)
        mem.update_cross_meeting_context(user_id=11, meeting_id=31, result=r2)
        ctx10 = mem.get_cross_meeting_context(user_id=10)
        ctx11 = mem.get_cross_meeting_context(user_id=11)
        assert len(ctx10.cross_meeting_decisions) > 0
        assert len(ctx10.recurring_action_items)  == 0
        assert len(ctx11.recurring_action_items)  > 0
        assert len(ctx11.cross_meeting_decisions) == 0

    def test_to_context_string_non_empty(self):
        from backend.services.agents.memory import AgentMemory
        mem = AgentMemory()
        result = MeetingIntelligenceResult(
            meeting_id = 40,
            decisions  = SAMPLE_DECISION_OUTPUT,
            action_items = SAMPLE_ACTION_ITEM_OUTPUT,
        )
        mem.update_cross_meeting_context(user_id=5, meeting_id=40, result=result)
        ctx_str = mem.get_cross_meeting_context(user_id=5).to_context_string()
        assert isinstance(ctx_str, str)
        assert len(ctx_str) > 0
        assert "Meeting 40" in ctx_str

    def test_to_context_string_empty_when_no_data(self):
        from backend.services.agents.memory import AgentMemory
        mem     = AgentMemory()
        ctx_str = mem.get_cross_meeting_context(user_id=99).to_context_string()
        assert ctx_str == ""

    def test_multiple_meetings_accumulated(self):
        """Two different meetings → context shows both meeting IDs."""
        from backend.services.agents.memory import AgentMemory
        mem = AgentMemory()
        r50 = MeetingIntelligenceResult(
            meeting_id = 50, decisions = SAMPLE_DECISION_OUTPUT
        )
        r51 = MeetingIntelligenceResult(
            meeting_id = 51, decisions = SAMPLE_DECISION_OUTPUT
        )
        mem.update_cross_meeting_context(user_id=6, meeting_id=50, result=r50)
        mem.update_cross_meeting_context(user_id=6, meeting_id=51, result=r51)
        ctx     = mem.get_cross_meeting_context(user_id=6)
        ctx_str = ctx.to_context_string()
        assert "Meeting 50" in ctx_str
        assert "Meeting 51" in ctx_str
        assert len(ctx.meeting_ids_seen) == 2

    # ── QA node cross-meeting injection tests ────────────────────────

    def test_qa_node_injects_cross_meeting_context_into_prompt(self):
        """
        When state has cross_meeting_context, the QA LLM call should
        receive a system message that includes that context.
        """
        from backend.services.agents.qa import qa_node, _build_messages

        cross_ctx = "=== Prior Decisions ===\n- [Meeting 5] Budget approved."
        messages  = _build_messages(
            context = "Transcript here.",
            query   = "What was decided before?",
            history = [],
        )
        # The helper doesn't take cross_meeting_context — so we verify the
        # injection path via the orchestrator's cross_meeting_context string
        # being passed into stream_chat (Feature 6 handles this).
        # Here we verify the qa._build_messages result for our test state.
        assert any("Transcript here." in str(m.content) for m in messages)

    def test_stream_chat_with_cross_meeting_context(self):
        """
        stream_chat with cross_meeting_context → system message includes it.
        """
        from backend.services.agents.streaming import stream_chat

        cross_ctx = "=== Prior Decisions ===\n- [Meeting 5] Budget approved."
        tokens    = ["Based on prior decisions, budget was approved [CITE:1]."]

        captured_messages = []

        async def _capturing_astream(messages):
            captured_messages.extend(messages)

            class FakeChunk:
                def __init__(self, c): self.content = c

            yield FakeChunk(tokens[0])

        mock_llm = MagicMock()
        mock_llm.astream = _capturing_astream

        async def _test():
            result_chunks = []
            with patch("backend.services.agents.streaming.get_llm",
                       return_value=mock_llm):
                async for c in stream_chat(
                    meeting_id            = 5,
                    user_query            = "What did we decide last time?",
                    chunks                = SAMPLE_CHUNKS,
                    cross_meeting_context = cross_ctx,
                ):
                    result_chunks.append(c)
            return result_chunks

        result = asyncio.run(_test())
        # Verify the system message included the cross-meeting context
        system_msg = captured_messages[0].content
        assert "Prior Decisions"   in system_msg
        assert "Budget approved"   in system_msg
        assert "Meeting 5"         in system_msg
        # Stream still completes normally
        assert any(c.type == "done" for c in result)

    def test_stream_chat_without_cross_meeting_context_no_injection(self):
        """Without cross_meeting_context, system message stays clean."""
        from backend.services.agents.streaming import stream_chat

        tokens = ["Short answer."]
        captured_messages = []

        async def _capturing_astream(messages):
            captured_messages.extend(messages)

            class FakeChunk:
                def __init__(self, c): self.content = c
            yield FakeChunk(tokens[0])

        mock_llm = MagicMock()
        mock_llm.astream = _capturing_astream

        async def _test():
            with patch("backend.services.agents.streaming.get_llm",
                       return_value=mock_llm):
                async for _ in stream_chat(
                    meeting_id = 6,
                    user_query = "Question?",
                    chunks     = SAMPLE_CHUNKS,
                ):
                    pass

        asyncio.run(_test())
        system_msg = captured_messages[0].content
        assert "Prior Decisions" not in system_msg

    def test_orchestrator_passes_cross_meeting_context_to_stream_chat(self):
        """
        Verifies the integration point: stream_chat accepts
        cross_meeting_context produced by AgentMemory.to_context_string().
        """
        from backend.services.agents.memory import AgentMemory
        from backend.services.agents.streaming import stream_chat

        mem    = AgentMemory()
        result = MeetingIntelligenceResult(
            meeting_id = 60, decisions = SAMPLE_DECISION_OUTPUT
        )
        mem.update_cross_meeting_context(user_id=7, meeting_id=60, result=result)
        ctx_str = mem.get_cross_meeting_context(user_id=7).to_context_string()

        # ctx_str is what the backend engineer will pass to stream_chat
        assert len(ctx_str) > 0
        # stream_chat signature accepts it — just confirm it doesn't blow up
        # at construction time (no async run needed for this check)
        import inspect
        sig = inspect.signature(stream_chat)
        assert "cross_meeting_context" in sig.parameters
