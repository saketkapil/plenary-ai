"""
tests/agents/test_schemas.py

Unit tests for Pydantic schemas — no LLM calls, no DB.
Verify field defaults, validators, and post-init computed fields.
"""

import pytest
from backend.services.agents.schemas import (
    ActionItem,
    ActionItemOutput,
    AgentCapability,
    Citation,
    Decision,
    DecisionOutput,
    FollowUpOutput,
    MeetingIntelligenceResult,
    Priority,
    QAOutput,
    RiskItem,
    RiskOutput,
    Severity,
    SummarizerOutput,
    SupervisorOutput,
    TopicSummary,
    TranscriptRef,
)


class TestTranscriptRef:
    def test_all_optional(self):
        ref = TranscriptRef()
        assert ref.chunk_id   is None
        assert ref.start_time is None
        assert ref.quote      is None

    def test_full_construction(self):
        ref = TranscriptRef(chunk_id=5, start_time=10.5, end_time=20.0, quote="hello")
        assert ref.chunk_id == 5


class TestSupervisorOutput:
    def test_defaults(self):
        out = SupervisorOutput(
            intent="meeting_summary",
            capabilities=[AgentCapability.SUMMARIZER],
        )
        assert out.parallel is True
        assert out.schema_version == "1.0"
        assert out.reasoning == ""

    def test_multi_cap(self):
        out = SupervisorOutput(
            intent="full_report",
            capabilities=[
                AgentCapability.SUMMARIZER,
                AgentCapability.ACTION_ITEM,
                AgentCapability.DECISION,
            ],
        )
        assert len(out.capabilities) == 3


class TestSummarizerOutput:
    def test_empty_defaults(self):
        out = SummarizerOutput()
        assert out.executive_summary == ""
        assert out.key_highlights    == []
        assert out.topic_summaries   == []

    def test_topic_summary(self):
        ts = TopicSummary(topic="Budget", summary="Budget was discussed.")
        assert ts.topic == "Budget"


class TestActionItemOutput:
    def test_total_computed(self):
        items = [
            ActionItem(task="Do X", priority=Priority.HIGH),
            ActionItem(task="Do Y", priority=Priority.LOW),
        ]
        out = ActionItemOutput(action_items=items)
        assert out.total == 2

    def test_empty(self):
        out = ActionItemOutput()
        assert out.total == 0

    def test_priority_defaults(self):
        item = ActionItem(task="Some task")
        assert item.priority == Priority.MEDIUM
        assert item.status   == "open"
        assert item.owner    is None
        assert item.deadline is None


class TestDecisionOutput:
    def test_total_computed(self):
        decisions = [
            Decision(
                description   = "Approved budget",
                decision_type = "approval",
                source        = TranscriptRef(),
            )
        ]
        out = DecisionOutput(decisions=decisions)
        assert out.total == 1

    def test_empty(self):
        out = DecisionOutput()
        assert out.decisions == []
        assert out.total     == 0


class TestRiskOutput:
    def test_critical_count(self):
        risks = [
            RiskItem(description="Auth blocked",    risk_type="blocker",    severity=Severity.CRITICAL, source=TranscriptRef()),
            RiskItem(description="Legal dependency", risk_type="dependency", severity=Severity.HIGH,     source=TranscriptRef()),
            RiskItem(description="Minor slowdown",   risk_type="risk",       severity=Severity.LOW,      source=TranscriptRef()),
        ]
        out = RiskOutput(risks=risks)
        assert out.total          == 3
        assert out.critical_count == 1

    def test_empty(self):
        out = RiskOutput()
        assert out.critical_count == 0


class TestQAOutput:
    def test_defaults(self):
        out = QAOutput(answer="Test answer")
        assert out.citations      == []
        assert out.used_expansion is False
        assert out.confidence     == "medium"

    def test_not_found_confidence(self):
        out = QAOutput(
            answer     = "Information not found in this meeting.",
            confidence = "not_found",
        )
        assert out.confidence == "not_found"


class TestMeetingIntelligenceResult:
    def test_all_none_by_default(self):
        result = MeetingIntelligenceResult(meeting_id=1)
        assert result.summary      is None
        assert result.action_items is None
        assert result.decisions    is None
        assert result.risks        is None
        assert result.qa           is None
        assert result.follow_up    is None
        assert result.partial      is False
        assert result.errors       == []

    def test_partial_flag(self):
        from backend.services.agents.schemas import AgentError
        result = MeetingIntelligenceResult(
            meeting_id = 1,
            errors     = [AgentError(agent="summarizer", message="failed")],
            partial    = True,
        )
        assert result.partial is True
        assert len(result.errors) == 1

    def test_serialisable(self):
        result = MeetingIntelligenceResult(meeting_id=42)
        json_str = result.model_dump_json()
        assert '"meeting_id": 42' in json_str or '"meeting_id":42' in json_str
