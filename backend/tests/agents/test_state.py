"""
tests/agents/test_state.py

Unit tests for MeetingAgentState and make_initial_state().
No LLM calls, no DB.
"""

import pytest
from backend.services.agents.schemas import AgentCapability
from backend.services.agents.state import make_initial_state
from backend.tests.agents.fixtures import SAMPLE_CHUNKS


class TestMakeInitialState:
    def test_required_fields(self):
        state = make_initial_state(
            meeting_id        = 7,
            requested_caps    = [AgentCapability.SUMMARIZER],
            transcript_chunks = SAMPLE_CHUNKS,
        )
        assert state["meeting_id"]        == 7
        assert state["requested_caps"]    == [AgentCapability.SUMMARIZER]
        assert len(state["transcript_chunks"]) == len(SAMPLE_CHUNKS)

    def test_optional_defaults(self):
        state = make_initial_state(
            meeting_id        = 1,
            requested_caps    = [],
            transcript_chunks = [],
        )
        assert state["user_query"]         is None
        assert state["chat_history"]       == []
        assert state["supervisor_output"]  is None
        assert state["summarizer_output"]  is None
        assert state["action_item_output"] is None
        assert state["decision_output"]    is None
        assert state["risk_output"]        is None
        assert state["qa_output"]          is None
        assert state["follow_up_output"]   is None
        assert state["retry_counts"]       == {}
        assert state["errors"]             == []
        assert state["finished"]           is False

    def test_with_all_params(self):
        from langchain_core.messages import HumanMessage
        history = [HumanMessage(content="hi")]
        state   = make_initial_state(
            meeting_id        = 99,
            requested_caps    = list(AgentCapability),
            transcript_chunks = SAMPLE_CHUNKS,
            user_query        = "What was decided?",
            meeting_metadata  = {"title": "Test Meeting"},
            chat_history      = history,
        )
        assert state["user_query"]       == "What was decided?"
        assert state["meeting_metadata"] == {"title": "Test Meeting"}
        assert len(state["chat_history"]) == 1
