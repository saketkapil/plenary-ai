"""
backend/services/agents/optimization/monitoring.py

Phase 6.9 — Monitoring & Observability.

Tracks per-agent and per-meeting metrics:
  - Latency (execution time per agent node)
  - Token usage (prompt + completion + total)
  - Cache hits/misses
  - Retry counts
  - Model used
  - Cost (USD estimate)
  - Error rates
  - Execution summary per run

Integrates with CostTracker for cost data.
Designed as a context manager for clean span tracking.

Public API
----------
    mon = Monitor()

    # Track a single agent execution
    with mon.span("summarizer", meeting_id=42) as span:
        output = summarizer_node(state)
        span.record_tokens(prompt=1200, completion=400, model="llama-3.3-70b-versatile")

    # Get metrics for a meeting
    metrics = mon.meeting_metrics(meeting_id=42)

    # Get aggregate stats
    stats = mon.global_stats()

    # Reset
    mon.reset()
"""

from __future__ import annotations

import logging
import time
import threading
from collections import defaultdict
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, Generator, List, Optional

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Span (a single timed agent execution)
# ---------------------------------------------------------------------------

@dataclass
class Span:
    """
    A single tracked execution span.

    Usage:
        span = Span(agent="summarizer", meeting_id=42)
        # ... do work ...
        span.finish()
    """
    agent:             str
    meeting_id:        int
    start_time:        float         = field(default_factory=time.monotonic)
    end_time:          Optional[float] = None
    duration_ms:       Optional[float] = None
    prompt_tokens:     int            = 0
    completion_tokens: int            = 0
    total_tokens:      int            = 0
    model:             str            = ""
    cost_usd:          float          = 0.0
    cache_hit:         bool           = False
    retries:           int            = 0
    error:             Optional[str]  = None
    user_id:           Optional[int]  = None
    extra:             Dict[str, Any] = field(default_factory=dict)
    timestamp:         datetime       = field(
        default_factory=lambda: datetime.now(timezone.utc)
    )

    def finish(self, error: Optional[str] = None) -> "Span":
        """Mark the span as complete."""
        self.end_time    = time.monotonic()
        self.duration_ms = round((self.end_time - self.start_time) * 1000, 2)
        if error:
            self.error = error
        return self

    def record_tokens(
        self,
        prompt:     int,
        completion: int,
        model:      str = "",
        user_id:    Optional[int] = None,
    ) -> None:
        """Record token counts for this span."""
        self.prompt_tokens     = prompt
        self.completion_tokens = completion
        self.total_tokens      = prompt + completion
        if model:
            self.model = model
        if user_id:
            self.user_id = user_id

        # Compute cost
        from backend.services.agents.optimization.cost_tracker import CostTracker
        self.cost_usd = CostTracker.estimate_cost(model, prompt, completion)

    def as_dict(self) -> Dict[str, Any]:
        return {
            "agent":              self.agent,
            "meeting_id":         self.meeting_id,
            "duration_ms":        self.duration_ms,
            "prompt_tokens":      self.prompt_tokens,
            "completion_tokens":  self.completion_tokens,
            "total_tokens":       self.total_tokens,
            "model":              self.model,
            "cost_usd":           self.cost_usd,
            "cache_hit":          self.cache_hit,
            "retries":            self.retries,
            "error":              self.error,
            "timestamp":          self.timestamp.isoformat(),
        }


# ---------------------------------------------------------------------------
# Monitor
# ---------------------------------------------------------------------------

class Monitor:
    """
    Lightweight, thread-safe metrics collector.

    All data is in-process. For production use, hook emit() to a metrics
    backend (Prometheus, Datadog, etc.) via subclassing or external sink.
    """

    def __init__(self) -> None:
        self._lock:    threading.Lock       = threading.Lock()
        self._spans:   List[Span]           = []
        self._sinks:   list                 = []   # callable(span) hooks

    # ------------------------------------------------------------------
    # Context manager span
    # ------------------------------------------------------------------

    @contextmanager
    def span(
        self,
        agent:      str,
        meeting_id: int,
        user_id:    Optional[int] = None,
    ) -> Generator[Span, None, None]:
        """
        Context manager that automatically records duration.

        Usage:
            with monitor.span("summarizer", meeting_id=42) as span:
                result = summarizer_node(state)
                span.record_tokens(prompt=1200, completion=400, model="llama-3.3-70b-versatile")
        """
        s = Span(agent=agent, meeting_id=meeting_id, user_id=user_id)
        try:
            yield s
            s.finish()
        except Exception as exc:
            s.finish(error=str(exc))
            raise
        finally:
            self._record_span(s)

    # ------------------------------------------------------------------
    # Manual span recording
    # ------------------------------------------------------------------

    def record(self, span: Span) -> None:
        """Record an already-finished Span."""
        self._record_span(span)

    def record_simple(
        self,
        agent:             str,
        meeting_id:        int,
        duration_ms:       float,
        prompt_tokens:     int   = 0,
        completion_tokens: int   = 0,
        model:             str   = "",
        cache_hit:         bool  = False,
        retries:           int   = 0,
        error:             Optional[str] = None,
        user_id:           Optional[int] = None,
    ) -> Span:
        """Create and record a span from individual fields."""
        span = Span(agent=agent, meeting_id=meeting_id, user_id=user_id)
        span.end_time          = span.start_time + duration_ms / 1000
        span.duration_ms       = duration_ms
        span.prompt_tokens     = prompt_tokens
        span.completion_tokens = completion_tokens
        span.total_tokens      = prompt_tokens + completion_tokens
        span.model             = model
        span.cache_hit         = cache_hit
        span.retries           = retries
        span.error             = error
        if model:
            from backend.services.agents.optimization.cost_tracker import CostTracker
            span.cost_usd = CostTracker.estimate_cost(model, prompt_tokens, completion_tokens)
        self._record_span(span)
        return span

    # ------------------------------------------------------------------
    # Querying
    # ------------------------------------------------------------------

    def meeting_metrics(self, meeting_id: int) -> Dict[str, Any]:
        """
        Aggregate all spans for a meeting.

        Returns a dict with per-agent breakdown and totals.
        """
        with self._lock:
            spans = [s for s in self._spans if s.meeting_id == meeting_id]

        return _aggregate_spans(spans, scope="meeting", scope_id=meeting_id)

    def agent_metrics(self, agent: str) -> Dict[str, Any]:
        """Aggregate all spans for a specific agent across all meetings."""
        with self._lock:
            spans = [s for s in self._spans if s.agent == agent]
        return _aggregate_spans(spans, scope="agent", scope_id=agent)

    def global_stats(self) -> Dict[str, Any]:
        """Aggregate all spans globally."""
        with self._lock:
            spans = list(self._spans)
        return _aggregate_spans(spans, scope="global", scope_id="all")

    def recent_spans(self, limit: int = 50) -> List[Dict[str, Any]]:
        """Return the most recent spans as dicts."""
        with self._lock:
            recent = self._spans[-limit:]
        return [s.as_dict() for s in recent]

    # ------------------------------------------------------------------
    # Sink registration (for external metrics export)
    # ------------------------------------------------------------------

    def add_sink(self, fn) -> None:
        """
        Register a callable sink that receives each Span after recording.

        Example:
            def my_sink(span: Span):
                prometheus_counter.inc(span.agent)
            monitor.add_sink(my_sink)
        """
        self._sinks.append(fn)

    # ------------------------------------------------------------------
    # Utilities
    # ------------------------------------------------------------------

    def reset(self) -> int:
        """Clear all spans. Returns count cleared."""
        with self._lock:
            count = len(self._spans)
            self._spans = []
        logger.info("Monitor: reset %d spans", count)
        return count

    def span_count(self) -> int:
        with self._lock:
            return len(self._spans)

    # ------------------------------------------------------------------
    # Internal
    # ------------------------------------------------------------------

    def _record_span(self, span: Span) -> None:
        """Append span to internal list and fire sinks."""
        with self._lock:
            self._spans.append(span)
            # Cap to prevent unbounded memory growth
            if len(self._spans) > 10_000:
                self._spans = self._spans[-5_000:]

        # Log the span
        if span.error:
            logger.warning(
                "Monitor: [%s] meeting=%d  %.1fms  tokens=%d  error=%s",
                span.agent, span.meeting_id, span.duration_ms or 0,
                span.total_tokens, span.error,
            )
        else:
            logger.debug(
                "Monitor: [%s] meeting=%d  %.1fms  tokens=%d  cost=$%.6f  "
                "cache=%s  retries=%d",
                span.agent, span.meeting_id, span.duration_ms or 0,
                span.total_tokens, span.cost_usd,
                "HIT" if span.cache_hit else "MISS",
                span.retries,
            )

        # Fire registered sinks
        for sink in self._sinks:
            try:
                sink(span)
            except Exception as exc:
                logger.warning("Monitor: sink error: %s", exc)


# ---------------------------------------------------------------------------
# Aggregation helper
# ---------------------------------------------------------------------------

def _aggregate_spans(
    spans:    List[Span],
    scope:    str,
    scope_id: Any,
) -> Dict[str, Any]:
    """Aggregate a list of spans into a metrics dict."""
    if not spans:
        return {
            "scope": scope, "scope_id": str(scope_id),
            "span_count": 0, "total_duration_ms": 0,
            "total_tokens": 0, "total_cost_usd": 0.0,
            "cache_hit_rate": 0.0, "error_rate": 0.0,
            "by_agent": {},
        }

    total_duration  = sum(s.duration_ms or 0 for s in spans)
    total_tokens    = sum(s.total_tokens for s in spans)
    total_cost      = sum(s.cost_usd for s in spans)
    cache_hits      = sum(1 for s in spans if s.cache_hit)
    errors          = sum(1 for s in spans if s.error)
    total_retries   = sum(s.retries for s in spans)

    # Per-agent breakdown
    by_agent: Dict[str, Dict[str, Any]] = defaultdict(
        lambda: {
            "calls": 0, "total_duration_ms": 0.0, "avg_duration_ms": 0.0,
            "total_tokens": 0, "cost_usd": 0.0, "errors": 0, "retries": 0,
            "cache_hits": 0,
        }
    )
    for s in spans:
        a = by_agent[s.agent]
        a["calls"]            += 1
        a["total_duration_ms"] = round(a["total_duration_ms"] + (s.duration_ms or 0), 2)
        a["total_tokens"]     += s.total_tokens
        a["cost_usd"]          = round(a["cost_usd"] + s.cost_usd, 6)
        a["errors"]           += 1 if s.error else 0
        a["retries"]          += s.retries
        a["cache_hits"]       += 1 if s.cache_hit else 0

    for a in by_agent.values():
        if a["calls"] > 0:
            a["avg_duration_ms"] = round(a["total_duration_ms"] / a["calls"], 2)

    return {
        "scope":            scope,
        "scope_id":         str(scope_id),
        "span_count":       len(spans),
        "total_duration_ms": round(total_duration, 2),
        "avg_duration_ms":  round(total_duration / len(spans), 2),
        "total_tokens":     total_tokens,
        "total_cost_usd":   round(total_cost, 6),
        "cache_hits":       cache_hits,
        "cache_hit_rate":   round(cache_hits / len(spans) * 100, 1),
        "errors":           errors,
        "error_rate":       round(errors / len(spans) * 100, 1),
        "total_retries":    total_retries,
        "by_agent":         dict(by_agent),
    }


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------

monitor = Monitor()
