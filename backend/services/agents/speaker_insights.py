"""
backend/services/agents/speaker_insights.py

Phase 5.3 — Speaker Insights (post-processing, no LLM call).

Produces a per-speaker breakdown by joining transcript chunk data
with existing agent outputs (action items, decisions).

Public API
----------
    from backend.services.agents.speaker_insights import generate_speaker_insights

    output = generate_speaker_insights(
        chunks       = transcript_chunks,    # List[ChunkContext]
        action_items = result.action_items,  # ActionItemOutput | None
        decisions    = result.decisions,     # DecisionOutput   | None
    )

Design notes
------------
Speaker identification
  - Source of truth is ChunkContext.speaker (set during diarization).
  - Chunks with speaker=None or speaker="" are attributed to "Unknown".
  - Speaker names are normalised (stripped, title-cased) before grouping
    so "alice" and "Alice" collapse to the same speaker.

Talk time
  - Computed from chunk (end_time - start_time).
  - Chunks missing timestamps contribute 0 s to talk time but still
    count toward word_count and chunk_count.

Word count
  - Approximated as len(text.split()) — fast, no NLP dependency.

Key points
  - Extracted as the first sentence of each chunk attributed to the
    speaker, deduplicated, capped at _MAX_KEY_POINTS per speaker.
  - This is a heuristic — good enough without an LLM call.

Action items / decisions
  - Joined by owner/participant field (case-insensitive prefix match).
  - A speaker is matched to an action item if their normalised name
    starts with the normalised owner string or vice versa.

Sentiment
  - Derived from simple keyword presence in that speaker's chunks.
  - Positive keywords: agree, great, excellent, perfect, good, yes,
                       approve, resolved, done, confirmed.
  - Negative keywords: blocked, risk, concern, issue, problem, fail,
                       delay, stuck, critical, escalate, no.
  - If positive_count > negative_count → positive
    If negative_count > positive_count → negative
    If both non-zero → mixed
    Otherwise → neutral
  This is intentionally lightweight — Feature 4 (Meeting Insights) will
  carry the more nuanced LLM-driven sentiment analysis.

Participation balance (on SpeakerInsightsOutput)
  - Computed in SpeakerInsightsOutput.model_post_init via talk_time_pct:
      ≥ 60% → dominated
      ≥ 40% → unbalanced
      < 40% → balanced
"""

from __future__ import annotations

import logging
import re
from collections import defaultdict
from typing import Dict, List, Optional, Set

from backend.services.agents.schemas import (
    ActionItemOutput,
    DecisionOutput,
    SpeakerInsight,
    SpeakerInsightsOutput,
)
from backend.services.agents.state import ChunkContext

logger = logging.getLogger(__name__)

_MAX_KEY_POINTS = 5
_UNKNOWN = "Unknown"

_POSITIVE_WORDS: Set[str] = {
    "agree", "agreed", "great", "excellent", "perfect", "good", "yes",
    "approve", "approved", "resolved", "done", "confirmed", "confirm",
    "success", "happy", "glad", "definitely", "absolutely",
}
_NEGATIVE_WORDS: Set[str] = {
    "blocked", "blocking", "block", "risk", "concern", "issue", "problem",
    "fail", "failed", "failure", "delay", "delayed", "stuck", "critical",
    "escalate", "escalation", "no", "not", "can't", "cannot", "won't",
    "worried", "worry", "uncertain", "unclear",
}


def generate_speaker_insights(
    chunks:       Optional[List[ChunkContext]] = None,
    action_items: Optional[ActionItemOutput]  = None,
    decisions:    Optional[DecisionOutput]    = None,
) -> SpeakerInsightsOutput:
    """
    Build a per-speaker participation breakdown.

    Parameters
    ----------
    chunks : list of ChunkContext, optional
        Transcript chunks with speaker labels and timestamps.
    action_items : ActionItemOutput, optional
        For joining action item ownership to speakers.
    decisions : DecisionOutput, optional
        For joining decision participation to speakers.

    Returns
    -------
    SpeakerInsightsOutput
        Always returns a valid output (never raises).
    """
    chunks_list = chunks or []

    if not chunks_list:
        logger.info("SpeakerInsights: no chunks — returning empty output")
        return SpeakerInsightsOutput(speakers=[])

    try:
        # ── 1. Aggregate raw stats per speaker ──────────────────────
        stats = _aggregate_chunk_stats(chunks_list)

        # ── 2. Compute total talk time for percentage calculation ────
        total_talk_time = sum(s["talk_time"] for s in stats.values())

        # ── 3. Build action-item and decision lookup maps ────────────
        action_map  = _build_action_map(action_items)
        decision_map = _build_decision_map(decisions)

        # ── 4. Assemble SpeakerInsight objects ───────────────────────
        speakers: List[SpeakerInsight] = []
        for raw_name, data in stats.items():
            norm = _normalise(raw_name)
            pct  = (
                round(data["talk_time"] / total_talk_time * 100, 1)
                if total_talk_time > 0 else 0.0
            )
            speakers.append(
                SpeakerInsight(
                    speaker            = raw_name,
                    talk_time_seconds  = round(data["talk_time"], 1),
                    talk_time_pct      = pct,
                    word_count         = data["word_count"],
                    chunk_count        = data["chunk_count"],
                    key_points         = data["key_points"][:_MAX_KEY_POINTS],
                    action_items_owned = _match_speaker(norm, action_map),
                    decisions_made     = _match_speaker(norm, decision_map),
                    sentiment          = _compute_sentiment(data["all_words"]),
                )
            )

        # Sort by talk time descending (most talkative first)
        speakers.sort(key=lambda s: s.talk_time_seconds, reverse=True)

        output = SpeakerInsightsOutput(speakers=speakers)
        logger.info(
            "SpeakerInsights: %d speakers  dominant=%s  balance=%s",
            output.total_speakers,
            output.dominant_speaker,
            output.participation_balance,
        )
        return output

    except Exception as exc:
        logger.warning("SpeakerInsights generation failed: %s", exc)
        return SpeakerInsightsOutput(speakers=[])


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _normalise(name: Optional[str]) -> str:
    """Strip whitespace, lowercase for comparison."""
    if not name:
        return _UNKNOWN.lower()
    return name.strip().lower()


def _display_name(name: Optional[str]) -> str:
    """Title-case for display."""
    if not name or not name.strip():
        return _UNKNOWN
    return name.strip().title()


def _aggregate_chunk_stats(chunks: List[ChunkContext]) -> Dict[str, dict]:
    """
    Walk all chunks and accumulate per-speaker:
      talk_time, word_count, chunk_count, key_points, all_words
    """
    stats: Dict[str, dict] = defaultdict(lambda: {
        "talk_time":  0.0,
        "word_count": 0,
        "chunk_count": 0,
        "key_points": [],
        "all_words":  [],
        "_seen_points": set(),  # dedup key points
    })

    for chunk in chunks:
        raw_name = _display_name(chunk.get("speaker"))
        text     = (chunk.get("text") or "").strip()
        start    = chunk.get("start_time")
        end      = chunk.get("end_time")

        s = stats[raw_name]
        s["chunk_count"] += 1

        # Talk time
        if start is not None and end is not None:
            duration = max(0.0, float(end) - float(start))
            s["talk_time"] += duration

        # Word count
        words = text.split()
        s["word_count"] += len(words)
        s["all_words"].extend(w.lower().strip(".,!?;:\"'") for w in words)

        # Key point: first sentence of chunk (heuristic)
        if text:
            first_sentence = _first_sentence(text)
            key = first_sentence.lower()
            if key not in s["_seen_points"] and len(first_sentence) > 10:
                s["_seen_points"].add(key)
                s["key_points"].append(first_sentence)

    # Remove internal helper keys before returning
    for s in stats.values():
        del s["_seen_points"]

    return dict(stats)


def _first_sentence(text: str) -> str:
    """Extract the first sentence (up to 120 chars)."""
    # Split on sentence-ending punctuation
    match = re.split(r"(?<=[.!?])\s", text, maxsplit=1)
    sentence = match[0].strip()
    return sentence[:120]


def _build_action_map(action_items: Optional[ActionItemOutput]) -> Dict[str, List[str]]:
    """
    Build a dict: normalised_owner → [task descriptions].
    Handles None owner gracefully.
    """
    result: Dict[str, List[str]] = defaultdict(list)
    if not action_items:
        return result
    for item in action_items.action_items:
        if item.owner:
            result[_normalise(item.owner)].append(item.task)
    return result


def _build_decision_map(decisions: Optional[DecisionOutput]) -> Dict[str, List[str]]:
    """
    Build a dict: normalised_participant → [decision descriptions].
    One decision may map to multiple participants.
    """
    result: Dict[str, List[str]] = defaultdict(list)
    if not decisions:
        return result
    for dec in decisions.decisions:
        for participant in dec.participants:
            result[_normalise(participant)].append(dec.description)
    return result


def _match_speaker(
    norm_speaker: str,
    lookup: Dict[str, List[str]],
) -> List[str]:
    """
    Find all entries in *lookup* whose key is a prefix match
    (or exact match) against *norm_speaker*.

    E.g. "alice" matches key "alice" and key "ali".
    This handles "Alice M." vs "Alice" gracefully.
    """
    results: List[str] = []
    for key, values in lookup.items():
        if key == norm_speaker or norm_speaker.startswith(key) or key.startswith(norm_speaker):
            results.extend(values)
    return list(dict.fromkeys(results))  # deduplicate preserving order


def _compute_sentiment(
    words: List[str],
) -> str:
    """
    Keyword-based sentiment over the speaker's full word list.
    Returns one of: "positive", "negative", "mixed", "neutral".
    """
    pos = sum(1 for w in words if w in _POSITIVE_WORDS)
    neg = sum(1 for w in words if w in _NEGATIVE_WORDS)

    if pos == 0 and neg == 0:
        return "neutral"
    if pos > 0 and neg > 0:
        return "mixed"
    if pos > neg:
        return "positive"
    return "negative"
