"""
backend/services/agents/optimization/__init__.py

Phase 6 — AI Optimization & Infrastructure package.

Modules
-------
prompt_manager    : Versioned prompt templates, compression, variables, validation
token_manager     : Token counting, pruning, dedup, truncation, sliding window
cost_tracker      : Token/cost tracking per meeting/user, cost reports
parallel_executor : Dependency-aware parallel execution, timeout, retry, cancellation
model_router      : Complexity/latency/token-aware LLM routing
response_cache    : Redis response cache keyed by transcript hash, TTL, invalidation
guardrails        : Schema validation, grounding checks, injection prevention, sanitization
monitoring        : Latency, tokens, cache hits, retries, cost metrics

All modules are opt-in — existing Phase 4/5 code is unaffected unless
explicitly wired to use these utilities.
"""

from backend.services.agents.optimization.prompt_manager import PromptManager, prompt_manager
from backend.services.agents.optimization.token_manager import TokenManager, token_manager
from backend.services.agents.optimization.cost_tracker import CostTracker, cost_tracker
from backend.services.agents.optimization.parallel_executor import ParallelExecutor, parallel_executor
from backend.services.agents.optimization.model_router import ModelRouter, model_router
from backend.services.agents.optimization.response_cache import ResponseCache, response_cache
from backend.services.agents.optimization.guardrails import Guardrails, guardrails
from backend.services.agents.optimization.monitoring import Monitor, monitor

__all__ = [
    "PromptManager",     "prompt_manager",
    "TokenManager",      "token_manager",
    "CostTracker",       "cost_tracker",
    "ParallelExecutor",  "parallel_executor",
    "ModelRouter",       "model_router",
    "ResponseCache",     "response_cache",
    "Guardrails",        "guardrails",
    "Monitor",           "monitor",
]
