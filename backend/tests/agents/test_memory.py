"""
tests/agents/test_memory.py

Unit tests for the memory layer (Tier 1 and Tier 3 — in-process, no DB).
Tier 2 (DB-backed) is covered separately via integration tests when a DB
session is available.
"""

import pytest
from langchain_core.messages import AIMessage, HumanMessage

from backend.services.agents.memory import AgentMemory, CrossMeetingContext
from backend.services.agents.schemas import AgentCapability
from backend.tests.agents.fixtures import (
    SAMPLE_ACTION_ITEM_OUTPUT,
    SAMPLE_DECISION_OUTPUT,
    SAMPLE_SUMMARIZER_OUTPUT,
)


class TestTier1ConversationMemory:
    def setup_method(self):
        self.mem = AgentMemory()

    def test_empty_by_default(self):
        history = self.mem.get_conversation(meeting_id=1, session_id="s1")
        assert history == []

    def test_save_and_retrieve(self):
        msgs = [HumanMessage(content="hi"), AIMessage(content="hello")]
        self.mem.save_conversation(1, "s1", msgs)
        retrieved = self.mem.get_conversation(1, "s1")
        assert len(retrieved) == 2
        assert retrieved[0].content == "hi"

    def test_different_sessions_isolated(self):
        self.mem.save_conversation(1, "s1", [HumanMessage(content="session 1")])
        self.mem.save_conversation(1, "s2", [HumanMessage(content="session 2")])
        assert self.mem.get_conversation(1, "s1")[0].content == "session 1"
        assert self.mem.get_conversation(1, "s2")[0].content == "session 2"

    def test_different_meetings_isolated(self):
        self.mem.save_conversation(1, "s1", [HumanMessage(content="meeting 1")])
        self.mem.save_conversation(2, "s1", [HumanMessage(content="meeting 2")])
        assert self.mem.get_conversation(1, "s1")[0].content == "meeting 1"
        assert self.mem.get_conversation(2, "s1")[0].content == "meeting 2"

    def test_cap_at_max_turns(self):
        # 25 turn pairs (50 messages) should be capped at 20 pairs
        msgs = []
        for i in range(25):
            msgs.append(HumanMessage(content=f"q{i}"))
            msgs.append(AIMessage(content=f"a{i}"))
        self.mem.save_conversation(1, "s1", msgs, max_turns=20)
        retrieved = self.mem.get_conversation(1, "s1")
        assert len(retrieved) <= 40   # 20 turn pairs * 2 messages

    def test_clear(self):
        self.mem.save_conversation(1, "s1", [HumanMessage(content="hello")])
        self.mem.clear_conversation(1, "s1")
        assert self.mem.get_conversation(1, "s1") == []

    def test_clear_nonexistent_is_safe(self):
        self.mem.clear_conversation(999, "nonexistent")   # should not raise


class TestTier3CrossMeetingMemory:
    def setup_method(self):
        self.mem = AgentMemory()

    def test_initialises_empty(self):
        ctx = self.mem.get_cross_meeting_context(user_id=1)
        assert isinstance(ctx, CrossMeetingContext)
        assert ctx.meeting_ids_seen        == []
        assert ctx.recurring_action_items  == []
        assert ctx.cross_meeting_decisions == []

    def test_update_with_result(self):
        from backend.services.agents.schemas import MeetingIntelligenceResult
        result = MeetingIntelligenceResult(
            meeting_id   = 42,
            action_items = SAMPLE_ACTION_ITEM_OUTPUT,
            decisions    = SAMPLE_DECISION_OUTPUT,
        )
        self.mem.update_cross_meeting_context(user_id=1, meeting_id=42, result=result)
        ctx = self.mem.get_cross_meeting_context(user_id=1)

        assert 42 in ctx.meeting_ids_seen
        assert len(ctx.recurring_action_items)  == len(SAMPLE_ACTION_ITEM_OUTPUT.action_items)
        assert len(ctx.cross_meeting_decisions)  == len(SAMPLE_DECISION_OUTPUT.decisions)

    def test_idempotent_same_meeting(self):
        from backend.services.agents.schemas import MeetingIntelligenceResult
        result = MeetingIntelligenceResult(
            meeting_id   = 42,
            action_items = SAMPLE_ACTION_ITEM_OUTPUT,
        )
        self.mem.update_cross_meeting_context(user_id=1, meeting_id=42, result=result)
        self.mem.update_cross_meeting_context(user_id=1, meeting_id=42, result=result)
        ctx = self.mem.get_cross_meeting_context(user_id=1)
        # Only ingested once
        assert ctx.meeting_ids_seen.count(42) == 1

    def test_different_users_isolated(self):
        from backend.services.agents.schemas import MeetingIntelligenceResult
        r1 = MeetingIntelligenceResult(meeting_id=1, action_items=SAMPLE_ACTION_ITEM_OUTPUT)
        r2 = MeetingIntelligenceResult(meeting_id=2)
        self.mem.update_cross_meeting_context(user_id=1, meeting_id=1, result=r1)
        self.mem.update_cross_meeting_context(user_id=2, meeting_id=2, result=r2)

        ctx1 = self.mem.get_cross_meeting_context(user_id=1)
        ctx2 = self.mem.get_cross_meeting_context(user_id=2)
        assert 1 in ctx1.meeting_ids_seen
        assert 1 not in ctx2.meeting_ids_seen

    def test_to_context_string_non_empty(self):
        from backend.services.agents.schemas import MeetingIntelligenceResult
        result = MeetingIntelligenceResult(
            meeting_id = 42,
            decisions  = SAMPLE_DECISION_OUTPUT,
        )
        self.mem.update_cross_meeting_context(user_id=1, meeting_id=42, result=result)
        ctx    = self.mem.get_cross_meeting_context(user_id=1)
        string = ctx.to_context_string()
        assert "Prior Decisions" in string
        assert "42"              in string

    def test_to_context_string_empty(self):
        ctx    = CrossMeetingContext(user_id=99)
        string = ctx.to_context_string()
        assert string == ""
