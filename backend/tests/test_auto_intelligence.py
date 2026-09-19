"""
backend/tests/test_auto_intelligence.py

Tests verifying:
1. Automatic intelligence synthesis in pipeline.
2. Output parity and persistence to DB tables (Summary, ActionItem, KeyDecision, AgentOutputCache).
3. Retrieval of cached intelligence via AgentMemory and GET /meetings/{id}/intelligence.
4. Non-fatal failure handling and fallback.
5. Safe retries and idempotency (no duplicate entries).
"""

import json
import pytest
from unittest.mock import MagicMock, patch
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from backend.database.database import Base
from backend.models.meeting import Meeting, MeetingStatus
from backend.models.summary import Summary
from backend.models.action_item import ActionItem
from backend.models.key_decision import KeyDecision
from backend.models.transcript import Transcript
from backend.models.meeting_chunk import MeetingChunk, EmbeddingStatus
from backend.services.agents.schemas import (
    AgentCapability,
    MeetingIntelligenceResult,
    SummarizerOutput,
    ActionItemOutput,
    ActionItem as AgentActionItem,
    DecisionOutput,
    Decision as AgentDecision,
    RiskOutput,
    RiskItem as AgentRisk,
    Severity,
    TimelineOutput,
    TimelineEvent,
    TimelineEventType,
    SpeakerInsightsOutput,
    InsightsOutput,
    RecommendationOutput,
)
from backend.services.agents.memory import agent_memory, AgentOutputCache
from backend.services.agents.persistence import persist_intelligence_result


@pytest.fixture
def in_memory_db():
    from sqlalchemy.pool import StaticPool
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine)
    session = Session()
    from backend.models.user import User
    user = User(id=1, full_name="Test User", email="test@example.com", password_hash="hash")
    session.add(user)
    session.commit()
    yield session
    session.close()


def _make_mock_intelligence_result(meeting_id: int) -> MeetingIntelligenceResult:
    return MeetingIntelligenceResult(
        meeting_id=meeting_id,
        summary=SummarizerOutput(
            executive_summary="Project kickoff discussing architecture and deliverables.",
            executive_brief="### Key Decisions\n- Adopt FastAPI\n\n### Critical Risks\n- Tight timeline",
            detailed_summary="Comprehensive summary discussing full system architecture with FastAPI and PostgreSQL.",
            key_highlights=["Adopted FastAPI", "Set 2-week deadline"],
        ),
        action_items=ActionItemOutput(
            action_items=[
                AgentActionItem(
                    task="Implement database schema migrations",
                    owner="Alice",
                    deadline="2026-10-01",
                    priority="high",
                    status="open",
                ),
                AgentActionItem(
                    task="Configure Celery worker queues",
                    owner="Bob",
                    deadline="2026-10-05",
                    priority="medium",
                    status="open",
                ),
            ],
            total=2,
        ),
        decisions=DecisionOutput(
            decisions=[
                AgentDecision(
                    description="Use PostgreSQL with async SQLAlchemy for backend persistence",
                    decision_type="decision",
                    participants=["Alice", "Bob"],
                )
            ],
            total=1,
        ),
        risks=RiskOutput(
            risks=[
                AgentRisk(
                    description="Tight deadline for alpha launch",
                    risk_type="risk",
                    severity="high",
                    mitigation="Scope MVP to core routes first",
                )
            ],
            total=1,
            critical_count=0,
        ),
        timeline=TimelineOutput(
            events=[
                TimelineEvent(
                    timestamp=10.5,
                    event_type=TimelineEventType.KEY_MOMENT,
                    description="Meeting Kickoff",
                ),
                TimelineEvent(
                    timestamp=120.0,
                    event_type=TimelineEventType.DECISION,
                    description="Decided on PostgreSQL architecture",
                ),
            ],
            total=2,
        ),
        speaker_insights=SpeakerInsightsOutput(
            speakers=[],
            total_speakers=2,
            dominant_speaker="Alice",
            participation_balance="balanced",
        ),
        insights=InsightsOutput(
            overall_sentiment="positive",
            meeting_effectiveness="high",
            effectiveness_reason="Action-oriented discussion with clear outcomes.",
        ),
        recommendations=RecommendationOutput(
            recommendations=[],
            total=0,
        ),
        capabilities_run=[
            AgentCapability.SUMMARIZER,
            AgentCapability.ACTION_ITEM,
            AgentCapability.DECISION,
            AgentCapability.RISK,
            AgentCapability.INSIGHTS,
            AgentCapability.RECOMMENDATIONS,
        ],
    )


def test_agent_memory_caching_and_schema_map(in_memory_db):
    """Verify that agent_memory can cache and retrieve full_result, timeline, and Phase 5 schemas."""
    meeting_id = 99
    result = _make_mock_intelligence_result(meeting_id)

    # Save full_result to cache
    agent_memory.save_meeting_cache(in_memory_db, meeting_id, "full_result", result)

    # Retrieve full_result from cache
    cached = agent_memory.get_meeting_cache(in_memory_db, meeting_id, "full_result")
    assert cached is not None
    assert cached.meeting_id == meeting_id
    assert cached.summary.executive_summary == result.summary.executive_summary
    assert len(cached.action_items.action_items) == 2
    assert cached.decisions.decisions[0].description == "Use PostgreSQL with async SQLAlchemy for backend persistence"
    assert cached.risks.risks[0].severity == "high"


def test_persistence_idempotency(in_memory_db):
    """Verify that persist_intelligence_result cleanly replaces previous records without duplicates."""
    meeting_id = 101
    meeting = Meeting(id=meeting_id, title="Test Meeting", uploaded_by=1, status="processing")
    in_memory_db.add(meeting)
    in_memory_db.commit()

    result = _make_mock_intelligence_result(meeting_id)

    # Run persistence first time
    persist_intelligence_result(in_memory_db, meeting_id, result)
    assert in_memory_db.query(Summary).filter(Summary.meeting_id == meeting_id).count() == 1
    assert in_memory_db.query(ActionItem).filter(ActionItem.meeting_id == meeting_id).count() == 2
    assert in_memory_db.query(KeyDecision).filter(KeyDecision.meeting_id == meeting_id).count() == 1

    # Run persistence second time (idempotency check)
    persist_intelligence_result(in_memory_db, meeting_id, result)
    assert in_memory_db.query(Summary).filter(Summary.meeting_id == meeting_id).count() == 1
    assert in_memory_db.query(ActionItem).filter(ActionItem.meeting_id == meeting_id).count() == 2
    assert in_memory_db.query(KeyDecision).filter(KeyDecision.meeting_id == meeting_id).count() == 1


def test_stage_intelligence_execution(in_memory_db):
    """Verify that MeetingProcessingPipeline._stage_intelligence runs orchestrator and persists results."""
    from backend.services.ai.pipeline import MeetingProcessingPipeline

    meeting_id = 105
    meeting = Meeting(id=meeting_id, title="Sprint Review", uploaded_by=1, status="processing")
    in_memory_db.add(meeting)
    in_memory_db.commit()

    pipeline = MeetingProcessingPipeline()
    mock_result = _make_mock_intelligence_result(meeting_id)

    with patch("backend.services.agents.orchestrator.run_meeting_intelligence", return_value=mock_result) as mock_orch:
        pipeline._stage_intelligence(
            meeting_id=meeting_id,
            clean_transcript="Alice: Let's use FastAPI and PostgreSQL. Bob: Agreed.",
            db=in_memory_db,
        )
        assert mock_orch.called
        # Check that DB was populated with rich intelligence
        saved_summary = in_memory_db.query(Summary).filter(Summary.meeting_id == meeting_id).first()
        assert saved_summary is not None
        assert "FastAPI" in saved_summary.summary

        saved_actions = in_memory_db.query(ActionItem).filter(ActionItem.meeting_id == meeting_id).all()
        assert len(saved_actions) == 2


def test_stage_intelligence_graceful_failure(in_memory_db):
    """Verify that if run_meeting_intelligence throws, it falls back without raising an unhandled exception."""
    from backend.services.ai.pipeline import MeetingProcessingPipeline

    meeting_id = 106
    meeting = Meeting(id=meeting_id, title="Sprint Review", uploaded_by=1, status="processing")
    in_memory_db.add(meeting)
    in_memory_db.commit()

    pipeline = MeetingProcessingPipeline()

    with patch("backend.services.agents.orchestrator.run_meeting_intelligence", side_effect=RuntimeError("Groq timeout")):
        with patch.object(pipeline, "_stage_summarise") as mock_fallback:
            pipeline._stage_intelligence(
                meeting_id=meeting_id,
                clean_transcript="Alice: Let's discuss.",
                db=in_memory_db,
            )
            # Fallback was called gracefully
            assert mock_fallback.called


def test_get_cached_intelligence_api_endpoint(in_memory_db):
    """Verify GET /meetings/{id}/intelligence returns cached intelligence for authenticated user."""
    from fastapi.testclient import TestClient
    from backend.main import app
    from backend.auth.dependencies import get_current_user
    from backend.database.database import get_db
    from backend.models.user import User

    meeting_id = 200
    user = in_memory_db.query(User).filter(User.id == 1).first()
    meeting = Meeting(id=meeting_id, title="Quarterly Planning", uploaded_by=1, status="completed")
    in_memory_db.add(meeting)
    in_memory_db.commit()

    mock_result = _make_mock_intelligence_result(meeting_id)
    agent_memory.save_meeting_cache(in_memory_db, meeting_id, "full_result", mock_result)

    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_db] = lambda: in_memory_db

    try:
        with patch("backend.database.database.SessionLocal", return_value=in_memory_db):
            client = TestClient(app)
            response = client.get(f"/meetings/{meeting_id}/intelligence")
            assert response.status_code == 200
            data = response.json()
            assert data["meeting_id"] == meeting_id
            assert "result" in data
            assert data["result"]["summary"]["executive_summary"] == mock_result.summary.executive_summary
            assert len(data["result"]["action_items"]["action_items"]) == 2
            assert data["result"]["risks"]["risks"][0]["severity"] == "high"
    finally:
        app.dependency_overrides.pop(get_current_user, None)
        app.dependency_overrides.pop(get_db, None)

