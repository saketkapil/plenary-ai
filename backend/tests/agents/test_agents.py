"""
tests/agents/test_agents.py

Unit tests for all agent nodes.
Each agent is tested in isolation using mocked LLM responses.
No real Groq API calls, no DB required.
"""

import json
import pytest
from unittest.mock import MagicMock, patch

from backend.services.agents.schemas import (
    ActionItemOutput,
    AgentCapability,
    DecisionOutput,
    FollowUpOutput,
    QAOutput,
    RiskOutput,
    SummarizerOutput,
    SupervisorOutput,
)
from backend.tests.agents.fixtures import (
    SAMPLE_ACTION_ITEM_OUTPUT,
    SAMPLE_DECISION_OUTPUT,
    SAMPLE_SUMMARIZER_OUTPUT,
    make_empty_state,
    make_full_state,
    make_qa_state,
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_llm_mock(json_payload: dict) -> MagicMock:
    """Return a mock ChatGroq that returns *json_payload* as its content."""
    mock = MagicMock()
    mock.invoke.return_value = MagicMock(content=json.dumps(json_payload))
    return mock


# ---------------------------------------------------------------------------
# Supervisor
# ---------------------------------------------------------------------------

class TestSupervisorNode:
    def test_routes_to_summarizer(self):
        from backend.services.agents.supervisor import supervisor_node
        state = make_full_state([AgentCapability.SUMMARIZER])
        state["user_query"] = "Summarize this meeting."
        payload = {
            "schema_version": "1.0",
            "intent": "meeting_summary",
            "capabilities": ["summarizer"],
            "parallel": True,
            "reasoning": "summary request",
        }
        with patch("backend.services.agents.supervisor.get_supervisor_llm",
                   return_value=_make_llm_mock(payload)):
            result = supervisor_node(state)

        assert result["supervisor_output"] is not None
        assert AgentCapability.SUMMARIZER in result["supervisor_output"].capabilities

    def test_fallback_on_all_failures(self):
        from backend.services.agents.supervisor import supervisor_node
        state = make_full_state()
        state["user_query"] = "Test"
        bad_mock = MagicMock()
        bad_mock.invoke.return_value = MagicMock(content="NOT JSON AT ALL {{{")
        with patch("backend.services.agents.supervisor.get_supervisor_llm",
                   return_value=bad_mock):
            result = supervisor_node(state)

        # Should fall back to summarizer, not raise
        assert result["supervisor_output"] is not None
        assert len(result["errors"]) > 0

    def test_respects_requested_caps(self):
        from backend.services.agents.supervisor import supervisor_node
        state = make_full_state([AgentCapability.ACTION_ITEM])
        state["user_query"] = "What are the action items?"
        payload = {
            "schema_version": "1.0",
            "intent": "action_items",
            "capabilities": ["action_item", "summarizer"],  # supervisor suggests both
            "parallel": True,
            "reasoning": "action item request",
        }
        with patch("backend.services.agents.supervisor.get_supervisor_llm",
                   return_value=_make_llm_mock(payload)):
            result = supervisor_node(state)

        # Should be filtered to only requested caps
        caps = result["supervisor_output"].capabilities
        assert AgentCapability.SUMMARIZER not in caps    # was not in requested_caps
        assert AgentCapability.ACTION_ITEM in caps


# ---------------------------------------------------------------------------
# Summarizer
# ---------------------------------------------------------------------------

class TestSummarizerNode:
    def test_produces_output(self):
        from backend.services.agents.summarizer import summarizer_node
        state   = make_full_state([AgentCapability.SUMMARIZER])
        payload = SAMPLE_SUMMARIZER_OUTPUT.model_dump()
        with patch("backend.services.agents.summarizer.get_agent_llm",
                   return_value=_make_llm_mock(payload)):
            result = summarizer_node(state)

        out = result["summarizer_output"]
        assert out is not None
        assert out.executive_summary != ""
        assert len(out.key_highlights) > 0

    def test_empty_transcript_returns_empty(self):
        from backend.services.agents.summarizer import summarizer_node
        state  = make_empty_state()
        result = summarizer_node(state)
        out    = result["summarizer_output"]
        assert out.executive_summary == ""
        assert out.key_highlights    == []
        assert result["errors"]      == []   # no error for empty — graceful


# ---------------------------------------------------------------------------
# Action Item
# ---------------------------------------------------------------------------

class TestActionItemNode:
    def test_extracts_items(self):
        from backend.services.agents.action_item import action_item_node
        state   = make_full_state([AgentCapability.ACTION_ITEM])
        payload = SAMPLE_ACTION_ITEM_OUTPUT.model_dump()
        with patch("backend.services.agents.action_item.get_agent_llm",
                   return_value=_make_llm_mock(payload)):
            result = action_item_node(state)

        out = result["action_item_output"]
        assert out.total > 0
        assert all(item.task for item in out.action_items)

    def test_empty_transcript(self):
        from backend.services.agents.action_item import action_item_node
        state  = make_empty_state()
        result = action_item_node(state)
        assert result["action_item_output"].total == 0
        assert result["errors"]                   == []


# ---------------------------------------------------------------------------
# Decision
# ---------------------------------------------------------------------------

class TestDecisionNode:
    def test_extracts_decisions(self):
        from backend.services.agents.decision import decision_node
        state   = make_full_state([AgentCapability.DECISION])
        payload = SAMPLE_DECISION_OUTPUT.model_dump()
        with patch("backend.services.agents.decision.get_agent_llm",
                   return_value=_make_llm_mock(payload)):
            result = decision_node(state)

        out = result["decision_output"]
        assert out.total > 0
        assert all(d.description for d in out.decisions)

    def test_empty_transcript(self):
        from backend.services.agents.decision import decision_node
        state  = make_empty_state()
        result = decision_node(state)
        assert result["decision_output"].total == 0


# ---------------------------------------------------------------------------
# Risk
# ---------------------------------------------------------------------------

class TestRiskNode:
    def test_detects_risks(self):
        from backend.services.agents.risk import risk_node
        state   = make_full_state([AgentCapability.RISK])
        payload = {
            "schema_version": "1.0",
            "risks": [
                {
                    "description":   "Auth service blocking mobile team.",
                    "risk_type":     "blocker",
                    "severity":      "critical",
                    "mitigation":    None,
                    "owner":         "Bob",
                    "source":        {"chunk_id": 2, "start_time": 92.0,
                                     "end_time": 120.0, "quote": "completely blocked"},
                }
            ],
            "total":          1,
            "critical_count": 1,
        }
        with patch("backend.services.agents.risk.get_agent_llm",
                   return_value=_make_llm_mock(payload)):
            result = risk_node(state)

        out = result["risk_output"]
        assert out.total          == 1
        assert out.critical_count == 1

    def test_empty_transcript(self):
        from backend.services.agents.risk import risk_node
        state  = make_empty_state()
        result = risk_node(state)
        assert result["risk_output"].total == 0


# ---------------------------------------------------------------------------
# QA
# ---------------------------------------------------------------------------

class TestQANode:
    def test_answers_with_citations(self):
        from backend.services.agents.qa import qa_node
        state   = make_qa_state("What did Bob say about the auth service?")
        payload = {
            "schema_version": "1.0",
            "answer":         "Bob said the mobile team is blocked on the auth service.",
            "citations": [
                {
                    "chunk_id":   2,
                    "start_time": 92.0,
                    "end_time":   120.0,
                    "speaker":    "Bob",
                    "excerpt":    "completely blocked on the auth service dependency",
                    "score":      0.92,
                }
            ],
            "used_expansion": False,
            "confidence":     "high",
        }
        with patch("backend.services.agents.qa.get_agent_llm",
                   return_value=_make_llm_mock(payload)):
            result = qa_node(state)

        out = result["qa_output"]
        assert out.answer    != ""
        assert len(out.citations) > 0
        assert out.confidence == "high"

    def test_no_query_returns_not_found(self):
        from backend.services.agents.qa import qa_node
        state = make_full_state([AgentCapability.QA])
        # No user_query set
        result = qa_node(state)
        assert result["qa_output"].confidence == "not_found"

    def test_appends_to_chat_history(self):
        from backend.services.agents.qa import qa_node
        state   = make_qa_state("What was decided?")
        payload = {
            "schema_version": "1.0",
            "answer":         "The Q3 roadmap was approved.",
            "citations":      [],
            "used_expansion": False,
            "confidence":     "high",
        }
        with patch("backend.services.agents.qa.get_agent_llm",
                   return_value=_make_llm_mock(payload)):
            result = qa_node(state)

        history = result["chat_history"]
        assert len(history) == 2     # HumanMessage + AIMessage
        assert "What was decided?" in history[0].content

    def test_empty_transcript_graceful(self):
        from backend.services.agents.qa import qa_node
        state = make_initial_state_empty_qa()
        result = qa_node(state)
        assert result["qa_output"].confidence == "not_found"
        assert result["errors"]               == []


def make_initial_state_empty_qa():
    """QA state with no chunks and a query."""
    from backend.services.agents.state import make_initial_state
    from backend.services.agents.schemas import AgentCapability
    return make_initial_state(
        meeting_id        = 42,
        requested_caps    = [AgentCapability.QA],
        transcript_chunks = [],       # no chunks
        user_query        = "What was the budget?",
    )


# ---------------------------------------------------------------------------
# Follow-Up
# ---------------------------------------------------------------------------

class TestFollowUpNode:
    def test_generates_all_artifacts(self):
        from backend.services.agents.follow_up import follow_up_node
        state = make_full_state([AgentCapability.FOLLOW_UP])
        # Inject upstream outputs
        state["summarizer_output"]  = SAMPLE_SUMMARIZER_OUTPUT
        state["action_item_output"] = SAMPLE_ACTION_ITEM_OUTPUT
        state["decision_output"]    = SAMPLE_DECISION_OUTPUT

        payload = {
            "schema_version":  "1.0",
            "follow_up_email": "Subject: Follow-up\n\nHi team, great meeting today...",
            "meeting_minutes": "# Minutes\n## Summary\nQ3 roadmap approved...",
            "next_agenda":     ["Auth service status", "EU legal update"],
            "reminders": [
                {
                    "action_item": "Schedule auth follow-up",
                    "owner":       "Bob",
                    "deadline":    "Thursday",
                    "message":     "Don't forget auth follow-up.",
                }
            ],
        }
        with patch("backend.services.agents.follow_up.get_agent_llm",
                   return_value=_make_llm_mock(payload)):
            result = follow_up_node(state)

        out = result["follow_up_output"]
        assert len(out.follow_up_email) > 0
        assert len(out.meeting_minutes) > 0
        assert len(out.next_agenda)     > 0
        assert len(out.reminders)       > 0

    def test_no_upstream_outputs_graceful(self):
        from backend.services.agents.follow_up import follow_up_node
        state   = make_full_state([AgentCapability.FOLLOW_UP])
        payload = {
            "schema_version":  "1.0",
            "follow_up_email": "",
            "meeting_minutes": "",
            "next_agenda":     [],
            "reminders":       [],
        }
        with patch("backend.services.agents.follow_up.get_agent_llm",
                   return_value=_make_llm_mock(payload)):
            result = follow_up_node(state)

        assert result["follow_up_output"] is not None
        assert result["errors"]           == []
