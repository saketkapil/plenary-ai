"""
backend/services/agents/optimization/cost_tracker.py

Phase 6.3 — Cost Tracker.

Tracks token usage and estimated cost per meeting and per user.
Generates cost reports broken down by agent, meeting, and user.

Groq pricing (as of 2026 — update MODEL_COSTS if prices change):
  llama-3.3-70b-versatile : $0.59 / 1M input tokens, $0.79 / 1M output tokens
  llama-3.1-8b-instant    : $0.05 / 1M input tokens, $0.08 / 1M output tokens

All costs are stored in USD. Counters are in-process (no DB required for
real-time tracking). Use save_to_db() / load_from_db() for persistence.

Public API
----------
    ct = CostTracker()

    # Record a single LLM call
    ct.record(
        meeting_id     = 42,
        agent          = "summarizer",
        model          = "llama-3.3-70b-versatile",
        prompt_tokens  = 1200,
        completion_tokens = 400,
    )

    # Get cost report for a meeting
    report = ct.meeting_report(meeting_id=42)

    # Get cost report for a user
    report = ct.user_report(user_id=7)

    # Get aggregate totals
    totals = ct.totals()
"""

from __future__ import annotations

import logging
import threading
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Groq model pricing table (USD per 1M tokens)
# ---------------------------------------------------------------------------

MODEL_COSTS: Dict[str, Dict[str, float]] = {
    "llama-3.3-70b-versatile": {
        "input":  0.59,
        "output": 0.79,
    },
    "llama-3.1-70b-versatile": {
        "input":  0.59,
        "output": 0.79,
    },
    "llama-3.1-8b-instant": {
        "input":  0.05,
        "output": 0.08,
    },
    "gemma2-9b-it": {
        "input":  0.20,
        "output": 0.20,
    },
    # Default fallback pricing (conservative estimate)
    "__default__": {
        "input":  0.59,
        "output": 0.79,
    },
}


# ---------------------------------------------------------------------------
# Data classes
# ---------------------------------------------------------------------------

@dataclass
class TokenUsageRecord:
    """A single recorded LLM call."""
    meeting_id:        int
    agent:             str
    model:             str
    prompt_tokens:     int
    completion_tokens: int
    total_tokens:      int
    estimated_cost:    float            # USD
    user_id:           Optional[int]    = None
    timestamp:         datetime         = field(
        default_factory=lambda: datetime.now(timezone.utc)
    )


@dataclass
class CostReport:
    """Aggregated cost report for a meeting or user."""
    scope:             str              # "meeting" or "user"
    scope_id:          int
    total_prompt_tokens:     int = 0
    total_completion_tokens: int = 0
    total_tokens:            int = 0
    estimated_cost_usd:      float = 0.0
    by_agent:                Dict[str, Dict[str, Any]] = field(default_factory=dict)
    by_model:                Dict[str, Dict[str, Any]] = field(default_factory=dict)
    call_count:              int = 0
    records:                 List[TokenUsageRecord] = field(default_factory=list)

    def summary(self) -> Dict[str, Any]:
        """Return a plain-dict summary suitable for JSON serialisation."""
        return {
            "scope":                   self.scope,
            "scope_id":                self.scope_id,
            "total_prompt_tokens":     self.total_prompt_tokens,
            "total_completion_tokens": self.total_completion_tokens,
            "total_tokens":            self.total_tokens,
            "estimated_cost_usd":      round(self.estimated_cost_usd, 6),
            "call_count":              self.call_count,
            "by_agent":                self.by_agent,
            "by_model":                self.by_model,
        }


# ---------------------------------------------------------------------------
# Cost Tracker
# ---------------------------------------------------------------------------

class CostTracker:
    """
    In-process token usage and cost tracker.

    Thread-safe for concurrent agent calls.
    """

    def __init__(self) -> None:
        self._lock    = threading.Lock()
        self._records: List[TokenUsageRecord] = []

    # ------------------------------------------------------------------
    # Recording
    # ------------------------------------------------------------------

    def record(
        self,
        meeting_id:        int,
        agent:             str,
        model:             str,
        prompt_tokens:     int,
        completion_tokens: int,
        user_id:           Optional[int] = None,
    ) -> TokenUsageRecord:
        """
        Record a single LLM call.

        Parameters
        ----------
        meeting_id : int
        agent : str
            Agent name (e.g. "summarizer", "qa").
        model : str
            Groq model id.
        prompt_tokens : int
            Tokens in the input/prompt.
        completion_tokens : int
            Tokens in the model's response.
        user_id : int, optional

        Returns
        -------
        TokenUsageRecord
        """
        cost = _estimate_cost(model, prompt_tokens, completion_tokens)
        rec  = TokenUsageRecord(
            meeting_id        = meeting_id,
            agent             = agent,
            model             = model,
            prompt_tokens     = prompt_tokens,
            completion_tokens = completion_tokens,
            total_tokens      = prompt_tokens + completion_tokens,
            estimated_cost    = cost,
            user_id           = user_id,
        )

        with self._lock:
            self._records.append(rec)

        logger.debug(
            "CostTracker: meeting=%d agent=%s model=%s "
            "prompt=%d completion=%d cost=$%.6f",
            meeting_id, agent, model,
            prompt_tokens, completion_tokens, cost,
        )
        return rec

    # ------------------------------------------------------------------
    # Reports
    # ------------------------------------------------------------------

    def meeting_report(self, meeting_id: int) -> CostReport:
        """Aggregate all records for a specific meeting."""
        with self._lock:
            records = [r for r in self._records if r.meeting_id == meeting_id]
        return _build_report("meeting", meeting_id, records)

    def user_report(self, user_id: int) -> CostReport:
        """Aggregate all records for a specific user."""
        with self._lock:
            records = [r for r in self._records if r.user_id == user_id]
        return _build_report("user", user_id, records)

    def totals(self) -> Dict[str, Any]:
        """Return global aggregate totals."""
        with self._lock:
            records = list(self._records)

        total_prompt     = sum(r.prompt_tokens     for r in records)
        total_completion = sum(r.completion_tokens for r in records)
        total_cost       = sum(r.estimated_cost    for r in records)

        # Group by model
        by_model: Dict[str, Dict[str, Any]] = defaultdict(
            lambda: {"prompt_tokens": 0, "completion_tokens": 0, "cost": 0.0, "calls": 0}
        )
        for r in records:
            by_model[r.model]["prompt_tokens"]     += r.prompt_tokens
            by_model[r.model]["completion_tokens"] += r.completion_tokens
            by_model[r.model]["cost"]              += r.estimated_cost
            by_model[r.model]["calls"]             += 1

        return {
            "total_records":           len(records),
            "total_prompt_tokens":     total_prompt,
            "total_completion_tokens": total_completion,
            "total_tokens":            total_prompt + total_completion,
            "estimated_cost_usd":      round(total_cost, 6),
            "by_model":                dict(by_model),
        }

    def global_report(self) -> Dict[str, Any]:
        """Alias for totals() with additional per-meeting breakdown."""
        with self._lock:
            records = list(self._records)

        totals = self.totals()

        # Per-meeting summary
        by_meeting: Dict[int, Dict[str, Any]] = defaultdict(
            lambda: {"tokens": 0, "cost": 0.0, "calls": 0}
        )
        for r in records:
            by_meeting[r.meeting_id]["tokens"] += r.total_tokens
            by_meeting[r.meeting_id]["cost"]   += r.estimated_cost
            by_meeting[r.meeting_id]["calls"]  += 1

        totals["by_meeting"] = {
            str(k): {**v, "cost": round(v["cost"], 6)}
            for k, v in by_meeting.items()
        }
        return totals

    # ------------------------------------------------------------------
    # Utilities
    # ------------------------------------------------------------------

    def reset(self) -> int:
        """Clear all records. Returns the number cleared."""
        with self._lock:
            count = len(self._records)
            self._records = []
        logger.info("CostTracker: reset %d records", count)
        return count

    def get_records(
        self,
        meeting_id: Optional[int] = None,
        user_id:    Optional[int] = None,
    ) -> List[TokenUsageRecord]:
        """Return raw records filtered by meeting/user."""
        with self._lock:
            records = list(self._records)

        if meeting_id is not None:
            records = [r for r in records if r.meeting_id == meeting_id]
        if user_id is not None:
            records = [r for r in records if r.user_id == user_id]
        return records

    @staticmethod
    def estimate_cost(
        model: str,
        prompt_tokens: int,
        completion_tokens: int,
    ) -> float:
        """Compute estimated cost in USD for a single call (static, no recording)."""
        return _estimate_cost(model, prompt_tokens, completion_tokens)


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _estimate_cost(model: str, prompt_tokens: int, completion_tokens: int) -> float:
    """Calculate USD cost from pricing table."""
    pricing = MODEL_COSTS.get(model, MODEL_COSTS["__default__"])
    input_cost  = (prompt_tokens     / 1_000_000) * pricing["input"]
    output_cost = (completion_tokens / 1_000_000) * pricing["output"]
    return input_cost + output_cost


def _build_report(
    scope:    str,
    scope_id: int,
    records:  List[TokenUsageRecord],
) -> CostReport:
    """Build a CostReport from a list of records."""
    report = CostReport(scope=scope, scope_id=scope_id, records=records)

    by_agent: Dict[str, Dict[str, Any]] = defaultdict(
        lambda: {"prompt_tokens": 0, "completion_tokens": 0, "cost": 0.0, "calls": 0}
    )
    by_model: Dict[str, Dict[str, Any]] = defaultdict(
        lambda: {"prompt_tokens": 0, "completion_tokens": 0, "cost": 0.0, "calls": 0}
    )

    for r in records:
        report.total_prompt_tokens     += r.prompt_tokens
        report.total_completion_tokens += r.completion_tokens
        report.total_tokens            += r.total_tokens
        report.estimated_cost_usd      += r.estimated_cost
        report.call_count              += 1

        by_agent[r.agent]["prompt_tokens"]     += r.prompt_tokens
        by_agent[r.agent]["completion_tokens"] += r.completion_tokens
        by_agent[r.agent]["cost"]              += r.estimated_cost
        by_agent[r.agent]["calls"]             += 1

        by_model[r.model]["prompt_tokens"]     += r.prompt_tokens
        by_model[r.model]["completion_tokens"] += r.completion_tokens
        by_model[r.model]["cost"]              += r.estimated_cost
        by_model[r.model]["calls"]             += 1

    # Round costs for readability
    report.estimated_cost_usd = round(report.estimated_cost_usd, 6)
    report.by_agent = {
        k: {**v, "cost": round(v["cost"], 6)} for k, v in by_agent.items()
    }
    report.by_model = {
        k: {**v, "cost": round(v["cost"], 6)} for k, v in by_model.items()
    }
    return report


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------

cost_tracker = CostTracker()
