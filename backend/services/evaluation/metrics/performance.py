"""
evaluation/metrics/performance.py

Performance Metrics for Phase 7.

Metrics:
- Response Latency
- Agent Latency
- Cache Hit Rate
- Token Usage
- Cost per Meeting
- Total LLM Cost
"""

from __future__ import annotations

import time
from typing import Dict, List, Optional
from dataclasses import dataclass, field
from collections import defaultdict


@dataclass
class LatencyMetrics:
    """Latency metrics for various operations."""
    response_latency_ms: float = 0.0
    transcription_latency_ms: float = 0.0
    embedding_latency_ms: float = 0.0
    rag_latency_ms: float = 0.0
    llm_latency_ms: float = 0.0
    total_latency_ms: float = 0.0


@dataclass
class TokenMetrics:
    """Token usage metrics."""
    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0
    prompt_tokens_by_model: Dict[str, int] = field(default_factory=dict)
    completion_tokens_by_model: Dict[str, int] = field(default_factory=dict)


@dataclass
class CostMetrics:
    """Cost tracking metrics."""
    prompt_cost: float = 0.0
    completion_cost: float = 0.0
    total_cost: float = 0.0
    cost_by_model: Dict[str, float] = field(default_factory=dict)
    cost_by_agent: Dict[str, float] = field(default_factory=dict)


@dataclass
class CacheMetrics:
    """Cache performance metrics."""
    hits: int = 0
    misses: int = 0
    hit_rate: float = 0.0
    miss_rate: float = 0.0


@dataclass
class PerformanceMetrics:
    """Complete performance metrics."""
    latency: LatencyMetrics = field(default_factory=LatencyMetrics)
    tokens: TokenMetrics = field(default_factory=TokenMetrics)
    costs: CostMetrics = field(default_factory=CostMetrics)
    cache: CacheMetrics = field(default_factory=CacheMetrics)
    agent_timings: Dict[str, float] = field(default_factory=dict)
    
    # Timing helpers
    _start_times: Dict[str, float] = field(default_factory=dict)
    
    def start_timing(self, name: str) -> None:
        """Start timing an operation."""
        self._start_times[name] = time.time()
    
    def stop_timing(self, name: str) -> float:
        """Stop timing and record latency."""
        if name in self._start_times:
            elapsed_ms = (time.time() - self._start_times[name]) * 1000
            self.agent_timings[name] = round(elapsed_ms, 2)
            del self._start_times[name]
            return elapsed_ms
        return 0.0
    
    def calculate_cache_metrics(self) -> None:
        """Calculate cache hit/miss rates."""
        total = self.cache.hits + self.cache.misses
        if total > 0:
            self.cache.hit_rate = round(self.cache.hits / total, 4)
            self.cache.miss_rate = round(self.cache.misses / total, 4)
    
    def calculate_total_cost(self) -> float:
        """Calculate total LLM cost."""
        return self.costs.total_cost
    
    def to_dict(self) -> dict:
        """Convert metrics to dictionary."""
        return {
            "latency": {
                "response_latency_ms": self.latency.response_latency_ms,
                "transcription_latency_ms": self.latency.transcription_latency_ms,
                "embedding_latency_ms": self.latency.embedding_latency_ms,
                "rag_latency_ms": self.latency.rag_latency_ms,
                "llm_latency_ms": self.latency.llm_latency_ms,
                "total_latency_ms": self.latency.total_latency_ms,
            },
            "tokens": {
                "prompt_tokens": self.tokens.prompt_tokens,
                "completion_tokens": self.tokens.completion_tokens,
                "total_tokens": self.tokens.total_tokens,
                "prompt_tokens_by_model": self.tokens.prompt_tokens_by_model,
                "completion_tokens_by_model": self.tokens.completion_tokens_by_model,
            },
            "costs": {
                "prompt_cost": self.costs.prompt_cost,
                "completion_cost": self.costs.completion_cost,
                "total_cost": self.costs.total_cost,
                "cost_by_model": self.costs.cost_by_model,
                "cost_by_agent": self.costs.cost_by_agent,
            },
            "cache": {
                "hits": self.cache.hits,
                "misses": self.cache.misses,
                "hit_rate": self.cache.hit_rate,
                "miss_rate": self.cache.miss_rate,
            },
            "agent_timings": self.agent_timings,
        }


class PerformanceTracker:
    """Performance tracker utility."""
    
    def __init__(self):
        self.metrics = PerformanceMetrics()
        self._measurements: Dict[str, List[float]] = defaultdict(list)
    
    def measure(self, name: str, value_ms: float) -> None:
        """Add a measurement."""
        self._measurements[name].append(value_ms)
    
    def get_average(self, name: str) -> float:
        """Get average measurement."""
        values = self._measurements.get(name, [])
        return round(sum(values) / len(values), 2) if values else 0.0
    
    def get_statistics(self) -> dict:
        """Get performance statistics."""
        stats = {}
        for name, values in self._measurements.items():
            stats[name] = {
                "avg_ms": self.get_average(name),
                "min_ms": round(min(values), 2) if values else 0.0,
                "max_ms": round(max(values), 2) if values else 0.0,
                "count": len(values),
            }
        return stats