"""
backend/services/agents/schemas.py

Phase 4 / Phase 5 — Pydantic output schemas for every agent.

Rules
-----
- All schemas are versioned (schema_version field).
- Every field that may be absent from a short / failed transcript is
  Optional with a sensible default so agents never crash the graph.
- Backend teammate consumes these directly from the API; field names and
  types are frozen — add new fields only at the END of each model.

Schema version changelog
------------------------
1.0  — Phase 4 baseline
1.1  — Phase 5 additions (additive only, no breaking changes):
         SummarizerOutput  : + executive_brief
         MeetingIntelligenceResult : + insights, recommendations,
                                       speaker_insights, timeline
"""

from __future__ import annotations

from enum import Enum
from typing import Any, Dict, List, Literal, Optional, Union

from pydantic import BaseModel, Field, field_validator, model_validator


# ---------------------------------------------------------------------------
# Shared primitives
# ---------------------------------------------------------------------------

class TranscriptRef(BaseModel):
    """A reference back to a specific chunk / timestamp in the transcript."""
    chunk_id:   Optional[int]   = Field(None, description="meeting_chunks.id")
    start_time: Optional[float] = Field(None, description="seconds from start")
    end_time:   Optional[float] = Field(None, description="seconds from start")
    quote:      Optional[str]   = Field(None, description="verbatim excerpt (≤ 200 chars)")

    @field_validator("start_time", "end_time", mode="before")
    @classmethod
    def _parse_time(cls, val: Any) -> Optional[float]:
        if val is None or val == "" or val == "null":
            return None
        if isinstance(val, (int, float)):
            return float(val)
        if isinstance(val, str):
            val = val.strip()
            if ":" in val:
                parts = val.split(":")
                try:
                    if len(parts) == 2:
                        return float(parts[0]) * 60 + float(parts[1])
                    if len(parts) == 3:
                        return float(parts[0]) * 3600 + float(parts[1]) * 60 + float(parts[2])
                except (ValueError, TypeError):
                    return None
            try:
                return float(val)
            except (ValueError, TypeError):
                return None
        return None


# ---------------------------------------------------------------------------
# Supervisor
# ---------------------------------------------------------------------------

class AgentCapability(str, Enum):
    SUMMARIZER       = "summarizer"
    ACTION_ITEM      = "action_item"
    DECISION         = "decision"
    RISK             = "risk"
    QA               = "qa"
    FOLLOW_UP        = "follow_up"
    INSIGHTS         = "insights"          # Phase 5.4
    RECOMMENDATIONS  = "recommendations"   # Phase 5.5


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
    schema_version:      Literal["1.0", "1.1"] = "1.1"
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
    # ── Phase 5.1 — Executive Brief (schema_version 1.1) ─────────────
    executive_brief:     str            = Field(
        "",
        description=(
            "3-5 sentence decision-maker-oriented brief. Focuses exclusively on: "
            "(1) key decisions made, (2) critical risks or blockers, "
            "(3) immediate next steps required. Distinct from executive_summary "
            "which describes what was discussed. This field answers: "
            "'What do I need to know and act on?'"
        ),
    )


# ---------------------------------------------------------------------------
# Action Item
# ---------------------------------------------------------------------------

class Priority(str, Enum):
    HIGH   = "high"
    MEDIUM = "medium"
    LOW    = "low"


class ActionItem(BaseModel):
    model_config = {"extra": "ignore"}

    task:     str            = Field(..., description="What needs to be done")
    owner:    Optional[str]  = Field(None, description="Person responsible (null if unclear)")
    deadline: Optional[str]  = Field(None, description="ISO-8601 date or natural language")
    priority: Priority       = Field(Priority.MEDIUM)
    status:   Literal["open", "in_progress", "done"] = "open"
    source:   Optional[TranscriptRef] = Field(None, description="Where this was found")

    @model_validator(mode="before")
    @classmethod
    def _normalize_action_item(cls, values: Any) -> Any:
        if isinstance(values, dict):
            status = values.get("status")
            if status not in ("open", "in_progress", "done"):
                values["status"] = "open"
            deadline = values.get("deadline")
            if deadline is not None and not isinstance(deadline, str):
                values["deadline"] = str(deadline)
        return values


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
    model_config = {"extra": "ignore"}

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

    @model_validator(mode="before")
    @classmethod
    def _remap_decision_fields(cls, values: Any) -> Any:
        if isinstance(values, dict):
            if not values.get("description") and values.get("decision"):
                values["description"] = values["decision"]
            elif not values.get("description"):
                values["description"] = ""
        return values


class DecisionOutput(BaseModel):
    schema_version: Literal["1.0"] = "1.0"
    decisions:      List[Decision] = Field(default_factory=list)
    total:          int = Field(0)

    def model_post_init(self, __context: Any) -> None:
        self.total = len(self.decisions)


# Export aliases for compatibility with meeting/intelligence routers
AgentActionItem = ActionItem
AgentDecision = Decision


# ---------------------------------------------------------------------------
# Risk Detection
# ---------------------------------------------------------------------------

class Severity(str, Enum):
    CRITICAL = "critical"
    HIGH     = "high"
    MEDIUM   = "medium"
    LOW      = "low"


class RiskItem(BaseModel):
    description:   str      = Field("", description="What the risk/blocker is")
    risk:          Optional[str] = Field(None, description="Alias for description")
    risk_type: Literal[
        "risk", "blocker", "dependency", "escalation", "unresolved_issue"
    ] = "risk"
    severity:      Severity = Field(Severity.MEDIUM)
    mitigation:    Optional[str] = Field(
        None, description="Suggested mitigation if mentioned"
    )
    owner:         Optional[str] = Field(None)
    source:        TranscriptRef = Field(default_factory=TranscriptRef)

    @model_validator(mode="before")
    @classmethod
    def _sync_risk_fields(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if not data.get("description") and data.get("risk"):
                data["description"] = data["risk"]
            elif not data.get("risk") and data.get("description"):
                data["risk"] = data["description"]
        return data


AgentRisk = RiskItem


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
    schema_version: Literal["1.0", "1.1"] = "1.1"
    meeting_id:     int

    # Per-agent outputs — None when agent was not requested or failed
    summary:        Optional[SummarizerOutput]  = None
    action_items:   Optional[ActionItemOutput]  = None
    decisions:      Optional[DecisionOutput]    = None
    risks:          Optional[RiskOutput]        = None
    qa:             Optional[QAOutput]          = None
    follow_up:      Optional[FollowUpOutput]    = None

    # ── Phase 5 outputs (schema_version 1.1) ────────────────────────
    # Set by post-processing functions; None when not requested
    insights:         Optional["InsightsOutput"]        = None
    recommendations:  Optional["RecommendationOutput"]  = None
    speaker_insights: Optional["SpeakerInsightsOutput"] = None
    timeline:         Optional["TimelineOutput"]        = None

    # Meta
    capabilities_run: List[AgentCapability]  = Field(default_factory=list)
    errors:           List[AgentError]       = Field(default_factory=list)
    partial:          bool = Field(
        False, description="True when some agents failed but others succeeded"
    )


# ---------------------------------------------------------------------------
# Phase 5 schemas
# Added here so MeetingIntelligenceResult forward-refs resolve correctly.
# Each section is fleshed out as its feature is built.
# ---------------------------------------------------------------------------

# ── 5.2 Timeline ─────────────────────────────────────────────────────────

class TimelineEventType(str, Enum):
    TOPIC_TRANSITION = "topic_transition"
    DECISION         = "decision"
    RISK_RAISED      = "risk_raised"
    ACTION_ASSIGNED  = "action_assigned"
    KEY_MOMENT       = "key_moment"


class TimelineEvent(BaseModel):
    """A single timestamped moment extracted from the meeting."""
    timestamp:   float            = Field(..., description="Seconds from start")
    event_type:  TimelineEventType
    description: str              = Field(..., description="What happened")
    speaker:     Optional[str]    = Field(None, description="Speaker if attributable")
    reference:   Optional[TranscriptRef] = Field(
        None, description="Back-reference to source chunk"
    )


class TimelineOutput(BaseModel):
    schema_version: Literal["1.1"] = "1.1"
    events:         List[TimelineEvent] = Field(default_factory=list)
    total:          int = Field(0)

    def model_post_init(self, __context: Any) -> None:
        self.total = len(self.events)


# ── 5.3 Speaker Insights ─────────────────────────────────────────────────

class SpeakerInsight(BaseModel):
    """Per-speaker breakdown of participation and contribution."""
    speaker:           str             = Field(..., description="Speaker identifier")
    talk_time_seconds: float           = Field(0.0, description="Total speaking time")
    talk_time_pct:     float           = Field(
        0.0, description="Share of total meeting talk time [0-100]"
    )
    word_count:        int             = Field(0, description="Approximate word count")
    chunk_count:       int             = Field(0, description="Number of chunks attributed")
    key_points:        List[str]       = Field(
        default_factory=list,
        description="Key points this speaker raised (derived from transcript)",
    )
    action_items_owned: List[str]      = Field(
        default_factory=list,
        description="Action items assigned to this speaker",
    )
    decisions_made:    List[str]       = Field(
        default_factory=list,
        description="Decisions this speaker was a participant in",
    )
    sentiment:         Literal["positive", "neutral", "negative", "mixed"] = "neutral"


class SpeakerInsightsOutput(BaseModel):
    schema_version: Literal["1.1"] = "1.1"
    speakers:       List[SpeakerInsight] = Field(default_factory=list)
    total_speakers: int = Field(0)
    # Most talkative speaker
    dominant_speaker: Optional[str] = Field(
        None, description="Speaker with highest talk_time_pct"
    )
    participation_balance: Literal["balanced", "unbalanced", "dominated"] = "balanced"

    def model_post_init(self, __context: Any) -> None:
        self.total_speakers = len(self.speakers)
        if self.speakers:
            top = max(self.speakers, key=lambda s: s.talk_time_pct)
            self.dominant_speaker = top.speaker
            if top.talk_time_pct >= 60:
                self.participation_balance = "dominated"
            elif top.talk_time_pct >= 40:
                self.participation_balance = "unbalanced"
            else:
                self.participation_balance = "balanced"


# ── 5.4 Meeting Insights ─────────────────────────────────────────────────

class SentimentShift(BaseModel):
    """A point in the meeting where overall tone shifted."""
    timestamp:    Optional[float] = None
    from_tone:    str             = Field(..., description="Tone before the shift")
    to_tone:      str             = Field(..., description="Tone after the shift")
    trigger:      Optional[str]   = Field(None, description="What caused the shift")


class RecurringTopic(BaseModel):
    """A topic that came up multiple times across the meeting."""
    topic:          str       = Field(..., description="Topic label")
    occurrences:    int       = Field(..., description="How many times it came up")
    chunk_ids:      List[int] = Field(default_factory=list)
    significance:   Literal["high", "medium", "low"] = "medium"


class InsightsOutput(BaseModel):
    schema_version:       Literal["1.1"] = "1.1"
    overall_sentiment:    Literal["positive", "neutral", "negative", "mixed"] = "neutral"
    sentiment_shifts:     List[SentimentShift] = Field(default_factory=list)
    recurring_topics:     List[RecurringTopic] = Field(default_factory=list)
    participation_note:   str = Field(
        "",
        description=(
            "Plain-English observation about participation balance, "
            "e.g. 'Alice dominated 68% of discussion.'"
        ),
    )
    meeting_effectiveness: Literal["high", "medium", "low"] = "medium"
    effectiveness_reason:  str = Field(
        "",
        description="One sentence explaining the effectiveness rating.",
    )
    key_tensions:          List[str] = Field(
        default_factory=list,
        description="Points of disagreement or unresolved friction identified.",
    )


# ── 5.5 Smart Recommendations ─────────────────────────────────────────────

class SourceRef(BaseModel):
    """
    Citation back to the upstream agent output that drove a recommendation.
    Uses the same pattern as QA Citation but references agent output, not chunks.
    """
    agent:       str            = Field(
        ..., description="Which agent produced the source: summarizer/action_item/decision/risk"
    )
    item_index:  Optional[int]  = Field(
        None, description="Index into the agent's output list (0-based)"
    )
    description: str            = Field(
        ..., description="Brief description of the referenced source item"
    )


class Recommendation(BaseModel):
    title:       str            = Field(..., description="Short recommendation title")
    detail:      str            = Field(
        ..., description="2-3 sentence explanation of the recommended action"
    )
    priority:    Literal["high", "medium", "low"] = "medium"
    sources:     List[SourceRef] = Field(
        default_factory=list,
        description="Which upstream agent outputs this is derived from",
    )
    category:    Literal[
        "process", "ownership", "risk_mitigation", "communication", "follow_up"
    ] = "process"


class RecommendationOutput(BaseModel):
    schema_version:  Literal["1.1"] = "1.1"
    recommendations: List[Recommendation] = Field(default_factory=list)
    total:           int = Field(0)

    def model_post_init(self, __context: Any) -> None:
        self.total = len(self.recommendations)


# Resolve forward references used in MeetingIntelligenceResult
MeetingIntelligenceResult.model_rebuild()
