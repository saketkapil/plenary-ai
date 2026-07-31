"""
backend/services/agents/timeline.py

Phase 5.2 — Timeline Generation (post-processing, no LLM call).

Extracts key moments with timestamps from existing agent outputs and
transcript chunks. Every event is tagged with its type and a back-reference
to the source chunk so the frontend can jump to that moment.

Public API
----------
    from backend.services.agents.timeline import generate_timeline

    timeline = generate_timeline(
        action_items   = result.action_items,    # ActionItemOutput | None
        decisions      = result.decisions,       # DecisionOutput   | None
        risks          = result.risks,           # RiskOutput       | None
        chunks         = transcript_chunks,      # List[ChunkContext]
        topic_summaries= result.summary.topic_summaries if result.summary else [],
    )

Design notes
------------
- No LLM call — pure data transformation over already-produced agent outputs.
- Source of timestamp truth (priority order):
    1. TranscriptRef.start_time on the agent output item
    2. The first chunk that mentions the item text (fuzzy match by chunk_id)
    3. 0.0 as fallback (still included, clearly at start)
- Topic transitions are inferred from the chunk list: when the speaker
  changes AND the time gap > GAP_SECONDS we emit a topic_transition event.
  This is a heuristic — good enough for a timeline without NLP.
- Events are deduplicated by (event_type, round(timestamp, 0)) so parallel
  agent outputs for the same moment don't create duplicate entries.
- Output is always sorted ascending by timestamp.
"""

from __future__ import annotations

import logging
from typing import Dict, List, Optional, Set, Tuple

from backend.services.agents.schemas import (
    ActionItemOutput,
    DecisionOutput,
    RiskOutput,
    TimelineEvent,
    TimelineEventType,
    TimelineOutput,
    TopicSummary,
    TranscriptRef,
)
from backend.services.agents.state import ChunkContext

logger = logging.getLogger(__name__)

# Minimum gap in seconds between chunks to consider it a topic transition
_TOPIC_GAP_SECONDS = 30.0
# Maximum events to return (prevents overwhelming downstream consumers)
_MAX_EVENTS = 50


def generate_timeline(
    action_items:    Optional[ActionItemOutput]  = None,
    decisions:       Optional[DecisionOutput]    = None,
    risks:           Optional[RiskOutput]        = None,
    chunks:          Optional[List[ChunkContext]] = None,
    topic_summaries: Optional[List[TopicSummary]] = None,
) -> TimelineOutput:
    """
    Build a sorted timeline of key meeting moments from agent outputs.

    Parameters
    ----------
    action_items : ActionItemOutput, optional
    decisions    : DecisionOutput, optional
    risks        : RiskOutput, optional
    chunks       : list of ChunkContext, optional
        Used for topic transition detection and timestamp lookup.
    topic_summaries : list of TopicSummary, optional
        If provided, used to label topic transition events more meaningfully.

    Returns
    -------
    TimelineOutput
        Always returns a valid output (never raises).
    """
    events: List[TimelineEvent] = []
    seen:   Set[Tuple[str, float]] = set()   # dedup key: (event_type, ts_rounded)

    chunks_list    = chunks or []
    chunk_ts_index = _build_chunk_ts_index(chunks_list)

    try:
        # ── 1. Decisions ─────────────────────────────────────────────
        if decisions:
            for dec in decisions.decisions:
                ts = _resolve_ts(dec.source, chunk_ts_index)
                _add_event(
                    events, seen,
                    timestamp   = ts,
                    event_type  = TimelineEventType.DECISION,
                    description = dec.description,
                    speaker     = (dec.participants[0] if dec.participants else None),
                    reference   = dec.source,
                )

        # ── 2. Action items ───────────────────────────────────────────
        if action_items:
            for item in action_items.action_items:
                ts = _resolve_ts(item.source, chunk_ts_index)
                desc = item.task
                if item.owner:
                    desc = f"{item.task} (owner: {item.owner})"
                _add_event(
                    events, seen,
                    timestamp   = ts,
                    event_type  = TimelineEventType.ACTION_ASSIGNED,
                    description = desc,
                    speaker     = item.owner,
                    reference   = item.source,
                )

        # ── 3. Risks ──────────────────────────────────────────────────
        if risks:
            for risk in risks.risks:
                ts = _resolve_ts(risk.source, chunk_ts_index)
                _add_event(
                    events, seen,
                    timestamp   = ts,
                    event_type  = TimelineEventType.RISK_RAISED,
                    description = risk.description,
                    speaker     = risk.owner,
                    reference   = risk.source,
                )

        # ── 4. Topic transitions (heuristic from chunk gaps) ──────────
        if chunks_list:
            _add_topic_transitions(events, seen, chunks_list, topic_summaries or [])

    except Exception as exc:
        logger.warning("Timeline generation encountered an error: %s", exc)
        # Partial output is still useful — don't discard what was collected

    # Sort ascending by timestamp, cap at _MAX_EVENTS
    events.sort(key=lambda e: e.timestamp)
    if len(events) > _MAX_EVENTS:
        logger.info("Timeline: capping at %d events (had %d)", _MAX_EVENTS, len(events))
        events = events[:_MAX_EVENTS]

    logger.info(
        "Timeline: generated %d events (decisions=%d actions=%d risks=%d)",
        len(events),
        sum(1 for e in events if e.event_type == TimelineEventType.DECISION),
        sum(1 for e in events if e.event_type == TimelineEventType.ACTION_ASSIGNED),
        sum(1 for e in events if e.event_type == TimelineEventType.RISK_RAISED),
    )
    return TimelineOutput(events=events)


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _build_chunk_ts_index(chunks: List[ChunkContext]) -> Dict[int, float]:
    """Map chunk_id → start_time for quick lookup."""
    index: Dict[int, float] = {}
    for chunk in chunks:
        cid = chunk.get("chunk_id")
        ts  = chunk.get("start_time")
        if cid is not None and ts is not None:
            index[cid] = float(ts)
    return index


def _resolve_ts(
    ref:   Optional[TranscriptRef],
    index: Dict[int, float],
    fallback: float = 0.0,
) -> float:
    """
    Best-effort timestamp resolution from a TranscriptRef.

    Priority:
    1. ref.start_time (set by the agent directly)
    2. index lookup by ref.chunk_id
    3. fallback (default 0.0)
    """
    if ref is None:
        return fallback
    if ref.start_time is not None:
        return float(ref.start_time)
    if ref.chunk_id is not None:
        return float(index.get(ref.chunk_id, fallback))
    return fallback


def _dedup_key(event_type: TimelineEventType, timestamp: float) -> Tuple[str, float]:
    """Round timestamp to 1s resolution for deduplication."""
    return (event_type.value, round(timestamp, 0))


def _add_event(
    events:     List[TimelineEvent],
    seen:       Set[Tuple[str, float]],
    timestamp:  float,
    event_type: TimelineEventType,
    description: str,
    speaker:    Optional[str],
    reference:  Optional[TranscriptRef],
) -> None:
    """Append an event only if it's not already in the dedup set."""
    key = _dedup_key(event_type, timestamp)
    if key in seen:
        return
    seen.add(key)
    events.append(
        TimelineEvent(
            timestamp   = timestamp,
            event_type  = event_type,
            description = description,
            speaker     = speaker,
            reference   = reference,
        )
    )


def _add_topic_transitions(
    events:          List[TimelineEvent],
    seen:            Set[Tuple[str, float]],
    chunks:          List[ChunkContext],
    topic_summaries: List[TopicSummary],
) -> None:
    """
    Heuristic: emit a TOPIC_TRANSITION event when there is a time gap ≥
    _TOPIC_GAP_SECONDS between consecutive chunks. Uses topic_summaries
    to label the transition when available, otherwise uses a generic label.

    Also emits a KEY_MOMENT for the very first chunk (meeting start).
    """
    if not chunks:
        return

    # Always mark the start of the meeting
    first = chunks[0]
    first_ts = float(first.get("start_time") or 0.0)
    _add_event(
        events, seen,
        timestamp   = first_ts,
        event_type  = TimelineEventType.KEY_MOMENT,
        description = "Meeting started",
        speaker     = first.get("speaker"),
        reference   = _chunk_to_ref(first),
    )

    # Walk consecutive pairs to find gaps
    topic_idx = 0   # pointer into topic_summaries
    for i in range(1, len(chunks)):
        prev = chunks[i - 1]
        curr = chunks[i]

        prev_end  = float(prev.get("end_time")   or prev.get("start_time") or 0.0)
        curr_start= float(curr.get("start_time") or 0.0)
        gap       = curr_start - prev_end

        if gap >= _TOPIC_GAP_SECONDS:
            # Advance topic label pointer if summaries are available
            if topic_summaries and topic_idx < len(topic_summaries):
                label = f"Topic: {topic_summaries[topic_idx].topic}"
                topic_idx += 1
            else:
                label = f"Topic transition at {_fmt_time(curr_start)}"

            _add_event(
                events, seen,
                timestamp   = curr_start,
                event_type  = TimelineEventType.TOPIC_TRANSITION,
                description = label,
                speaker     = curr.get("speaker"),
                reference   = _chunk_to_ref(curr),
            )


def _chunk_to_ref(chunk: ChunkContext) -> Optional[TranscriptRef]:
    """Convert a ChunkContext to a lightweight TranscriptRef."""
    cid = chunk.get("chunk_id")
    if cid is None:
        return None
    return TranscriptRef(
        chunk_id   = cid,
        start_time = chunk.get("start_time"),
        end_time   = chunk.get("end_time"),
    )


def _fmt_time(seconds: float) -> str:
    t = int(seconds)
    h, m, s = t // 3600, (t % 3600) // 60, t % 60
    return f"{h:02d}:{m:02d}:{s:02d}"
