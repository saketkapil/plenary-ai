"""
backend/services/agents/schemas.py

Phase 4 — Pydantic output schemas for every agent.

Rules
-----
- All schemas are versioned (schema_version field).
- Every field that may be absent from a short / failed transcript is
  Optional with a sensible default so agents never crash the graph.
- Backend teammate consumes these directly from the API; field names and
  types are frozen — add new fields only at the END of each model.
"""

from __future__ import annotations

from enum import Enum
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Shared primitives
# ---------------------------------------------------------------------------

class TranscriptRef(BaseModel):
    """A reference back to a specific chunk / timestamp in the transcript."""
    chunk_id:   Optional[int]   = Field(None, description="meeting_chunks.id")
    start_time: Optional[float] = Field(None, description="seconds from start")
    end_time:   Optional[float] = Field(None, description="seconds from start")
    quote:      Optional[str]   = Field(None, description="verbatim excerpt (≤ 200 chars)")


# ---------------------------------------------------------------------------
# Supervisor
# ---------------------------------------------------------------------------

class AgentCapability(str, Enum):
    SUMMARIZER  = "summarizer"
    ACTION_ITEM = "action_item"
    DECISION    = "decision"
    RISK        = "risk"
    QA          = "qa"
    FOLLOW_UP   = "follow_up"


class SupervisorOutput(BaseModel):
    schema_version:  Literal["1.0"] = "1.0"
    intent:          str             = Field(..., description="Classified intent label")
    capabilities:    List[AgentCapability] = Field(
        ..., description="Which agents to invoke"
    )
    parallel:        bool            = Field(
        True, description="Run capabilities in parallel where possible"
    )
    reasoning:       str             = Field(
        "", description="One-sentence explanation of routing decision"
    )


# ---------------------------------------------------------------------------
# Summarizer
# ---------------------------------------------------------------------------

class TopicSummary(BaseModel):
    topic:   str = Field(..., description="Topic title")
    summary: str = Field(..., description="1–3 sentence summary of this topic")


class SummarizerOutput(BaseModel):
    schema_version:      Literal["1.0"] = "1.0"
    executive_summary:   str            = Field(
        "", description="2–3 sentence executive summary"
    )
    detailed_summary:    str            = Field(
        "", description="Full paragraph-level summary"
    )
    key_highlights:      List[str]      = Field(
        default_factory=list, description="Bullet-point highlights"
    )
    discussion_points:   List[str]      = Field(
        default_factory=list, description="Main topics discussed"
    )
    topic_summaries:     List[TopicSummary] = Field(
        default_factory=list, description="Per-topic breakdown"
    )


# ---------------------------------------------------------------------------
# Action Item
# ---------------------------------------------------------------------------

class Priority(str, Enum):
    HIGH   = "high"
    MEDIUM = "medium"
    LOW    = "low"


class ActionItem(BaseModel):
    task:     str            = Field(..., description="What needs to be done")
    owner:    Optional[str]  = Field(None, description="Person responsible (null if unclear)")
    deadline: Optional[str]  = Field(None, description="ISO-8601 date or natural language")
    priority: Priority       = Field(Priority.MEDIUM)
    status:   Literal["open", "in_progress", "done"] = "open"
    source:   Optional[TranscriptRef] = Field(None, description="Where this was found")


class ActionItemOutput(BaseModel):
    schema_version: Literal["1.0"] = "1.0"
    action_items:   List[ActionItem] = Field(default_factory=list)
    total:          int = Field(0, description="len(action_items)")

    def model_post_init(self, __context: Any) -> None:
        self.total = len(self.action_items)


# ---------------------------------------------------------------------------
# Decision Extraction
# ---------------------------------------------------------------------------

class Decision(BaseModel):
    description: str            = Field(..., description="What was decided")
    decision_type: Literal[
        "decision", "agreement", "conclusion", "approval", "rejection"
    ] = "decision"
    participants: List[str]     = Field(
        default_factory=list, description="Speakers involved"
    )
    source:       TranscriptRef = Field(
        default_factory=TranscriptRef,
        description="Transcript reference for traceability"
    )


class DecisionOutput(BaseModel):
    schema_version: Literal["1.0"] = "1.0"
    decisions:      List[Decision] = Field(default_factory=list)
    total:          int = Field(0)

    def model_post_init(self, __context: Any) -> None:
        self.total = len(self.decisions)


# ---------------------------------------------------------------------------
# Risk Detection
# ---------------------------------------------------------------------------

class Severity(str, Enum):
    CRITICAL = "critical"
    HIGH     = "high"
    MEDIUM   = "medium"
    LOW      = "low"


class RiskItem(BaseModel):
    description:   str      = Field(..., description="What the risk/blocker is")
    risk_type: Literal[
        "risk", "blocker", "dependency", "escalation", "unresolved_issue"
    ] = "risk"
    severity:      Severity = Field(Severity.MEDIUM)
    mitigation:    Optional[str] = Field(
        None, description="Suggested mitigation if mentioned"
    )
    owner:         Optional[str] = Field(None)
    source:        TranscriptRef = Field(default_factory=TranscriptRef)


class RiskOutput(BaseModel):
    schema_version: Literal["1.0"] = "1.0"
    risks:          List[RiskItem] = Field(default_factory=list)
    total:          int = Field(0)
    critical_count: int = Field(0)

    def model_post_init(self, __context: Any) -> None:
        self.total          = len(self.risks)
        self.critical_count = sum(
            1 for r in self.risks if r.severity == Severity.CRITICAL
        )


# ---------------------------------------------------------------------------
# Meeting QA
# ---------------------------------------------------------------------------

class Citation(BaseModel):
    chunk_id:   Optional[int]   = None
    start_time: Optional[float] = None
    end_time:   Optional[float] = None
    speaker:    Optional[str]   = None
    excerpt:    Optional[str]   = Field(None, description="Relevant quote (≤ 150 chars)")
    score:      Optional[float] = Field(None, description="Similarity score [0-1]")


class QAOutput(BaseModel):
    schema_version: Literal["1.0"] = "1.0"
    answer:         str             = Field(..., description="Grounded answer")
    citations:      List[Citation]  = Field(default_factory=list)
    used_expansion: bool            = Field(
        False, description="True if retrieval window was widened"
    )
    confidence:     Literal["high", "medium", "low", "not_found"] = "medium"


# ---------------------------------------------------------------------------
# Follow-Up
# ---------------------------------------------------------------------------

class ReminderSuggestion(BaseModel):
    action_item: str           = Field(..., description="Task to remind about")
    owner:       Optional[str] = None
    deadline:    Optional[str] = None
    message:     str           = Field(..., description="Suggested reminder text")


class FollowUpOutput(BaseModel):
    schema_version:    Literal["1.0"] = "1.0"
    follow_up_email:   str = Field("", description="Draft follow-up email (Markdown)")
    meeting_minutes:   str = Field("", description="Formatted meeting minutes (Markdown)")
    next_agenda:       List[str] = Field(
        default_factory=list, description="Proposed agenda items for next meeting"
    )
    reminders:         List[ReminderSuggestion] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Aggregated pipeline output (what the backend API returns)
# ---------------------------------------------------------------------------

class AgentError(BaseModel):
    agent:   str = Field(..., description="Which agent failed")
    message: str = Field(..., description="Error message")
    retries: int = Field(0,    description="How many retries were attempted")


class MeetingIntelligenceResult(BaseModel):
    """
    Top-level result returned by run_meeting_intelligence().
    Backend teammate consumes this directly.
    """
    schema_version: Literal["1.0"] = "1.0"
    meeting_id:     int

    # Per-agent outputs — None when agent was not requested or failed
    summary:        Optional[SummarizerOutput]  = None
    action_items:   Optional[ActionItemOutput]  = None
    decisions:      Optional[DecisionOutput]    = None
    risks:          Optional[RiskOutput]        = None
    qa:             Optional[QAOutput]          = None
    follow_up:      Optional[FollowUpOutput]    = None

    # Meta
    capabilities_run: List[AgentCapability]  = Field(default_factory=list)
    errors:           List[AgentError]       = Field(default_factory=list)
    partial:          bool = Field(
        False, description="True when some agents failed but others succeeded"
    )
