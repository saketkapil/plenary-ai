"""
backend/services/agents/optimization/model_router.py

Phase 6.5 — Model Router.

Routes LLM requests to the best available Groq model based on:
  - Token size (small prompts → fast/cheap 8b, large → 70b)
  - Task complexity (classification → 8b, multi-step reasoning → 70b)
  - Latency preference (real-time → 8b, batch → 70b)
  - Explicit capability requirements (JSON mode → 70b only)

Routing is fully configurable via ModelRoutingConfig and can be
overridden per-call.

Public API
----------
    router = ModelRouter()

    # Route automatically
    model = router.route(
        task       = "summarizer",
        token_count= 3200,
        require_json_mode = True,
    )

    # Get configured LLM for a task
    llm = router.get_llm_for_task("summarizer", token_count=3200)

    # Update config
    router.set_routing_config(ModelRoutingConfig(token_threshold=2000))

    # Get routing explanation (for logs/debug)
    explanation = router.explain_routing("summarizer", token_count=3200)
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Dict, List, Optional

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Model definitions
# ---------------------------------------------------------------------------

from backend.config import settings

_ACTIVE_MODEL = getattr(settings, "GROQ_MODEL", "openai/gpt-oss-120b")

GROQ_MODELS = {
    "openai/gpt-oss-120b": {
        "context_window":  128_000,
        "supports_json":   True,
        "speed":           "fast",
        "quality":         "high",
        "cost_tier":       "medium",
    },
    "groq/compound": {
        "context_window":  128_000,
        "supports_json":   True,
        "speed":           "fast",
        "quality":         "high",
        "cost_tier":       "medium",
    },
    "qwen/qwen3.8-27b": {
        "context_window":  128_000,
        "supports_json":   True,
        "speed":           "fast",
        "quality":         "high",
        "cost_tier":       "medium",
    },
    "llama-3.3-70b-versatile": {
        "context_window":  128_000,
        "supports_json":   True,
        "speed":           "medium",
        "quality":         "high",
        "cost_tier":       "medium",
    },
    "llama-3.1-8b-instant": {
        "context_window":  128_000,
        "supports_json":   False,
        "speed":           "fast",
        "quality":         "medium",
        "cost_tier":       "low",
    },
}

# Default model assignments per agent
DEFAULT_AGENT_MODELS: Dict[str, str] = {
    "supervisor":      _ACTIVE_MODEL,
    "summarizer":      _ACTIVE_MODEL,
    "action_item":     _ACTIVE_MODEL,
    "decision":        _ACTIVE_MODEL,
    "risk":            _ACTIVE_MODEL,
    "qa":              _ACTIVE_MODEL,
    "follow_up":       _ACTIVE_MODEL,
    "insights":        _ACTIVE_MODEL,
    "recommendations": _ACTIVE_MODEL,
    "__default__":     _ACTIVE_MODEL,
}


# ---------------------------------------------------------------------------
# Routing config
# ---------------------------------------------------------------------------

@dataclass
class ModelRoutingConfig:
    """
    Controls automatic model routing thresholds.

    Attributes
    ----------
    token_threshold : int
        Prompts over this size use the high-quality model.
        Prompts under this use the fast/cheap model.
    fast_model : str
        Model to use for small/simple tasks.
    quality_model : str
        Model to use for large/complex tasks.
    json_model : str
        Model to use when JSON mode is required.
    latency_sensitive_tasks : list of str
        Tasks that should always use the fast model regardless of size.
    quality_required_tasks : list of str
        Tasks that always use the quality model regardless of size.
    enabled : bool
        When False, routing is disabled and DEFAULT_AGENT_MODELS are used.
    """
    token_threshold:           int          = 2000
    fast_model:                str          = _ACTIVE_MODEL
    quality_model:             str          = _ACTIVE_MODEL
    json_model:                str          = _ACTIVE_MODEL
    latency_sensitive_tasks:   List[str]    = field(
        default_factory=lambda: ["supervisor"]
    )
    quality_required_tasks:    List[str]    = field(
        default_factory=lambda: [
            "summarizer", "action_item", "decision", "risk",
            "insights", "recommendations", "follow_up",
        ]
    )
    enabled:                   bool         = True


# ---------------------------------------------------------------------------
# Model Router
# ---------------------------------------------------------------------------

class ModelRouter:
    """
    Routes LLM requests to the appropriate Groq model.

    Design principles:
    - Never break JSON mode: if require_json_mode=True, always route to
      a JSON-capable model.
    - Quality required tasks bypass the token threshold.
    - Configuration is hot-swappable via set_routing_config().
    """

    def __init__(self, config: Optional[ModelRoutingConfig] = None) -> None:
        self._config = config or ModelRoutingConfig()
        self._route_history: List[Dict] = []   # for explain_routing / debug

    # ------------------------------------------------------------------
    # Main routing entry point
    # ------------------------------------------------------------------

    def route(
        self,
        task:              str,
        token_count:       int  = 0,
        require_json_mode: bool = True,
        latency_priority:  bool = False,
        force_model:       Optional[str] = None,
    ) -> str:
        """
        Choose the best model for a task.

        Parameters
        ----------
        task : str
            Agent/task name (e.g. "summarizer", "qa").
        token_count : int
            Estimated total prompt tokens. Used for routing decisions.
        require_json_mode : bool
            When True, only JSON-capable models are eligible.
        latency_priority : bool
            When True, always prefer the fast model (overrides quality rules).
        force_model : str, optional
            Skip routing and return this model directly.

        Returns
        -------
        str
            Groq model id.
        """
        if force_model:
            logger.debug("ModelRouter: forced model=%s for task=%s", force_model, task)
            return force_model

        if not self._config.enabled:
            model = DEFAULT_AGENT_MODELS.get(task, DEFAULT_AGENT_MODELS["__default__"])
            logger.debug("ModelRouter: routing disabled, using default=%s", model)
            return model

        reason = self._decide(task, token_count, require_json_mode, latency_priority)
        model  = reason["model"]

        self._route_history.append(reason)
        if len(self._route_history) > 1000:
            self._route_history = self._route_history[-500:]

        logger.debug(
            "ModelRouter: task=%s tokens=%d json=%s → %s (%s)",
            task, token_count, require_json_mode, model, reason["reason"],
        )
        return model

    def get_llm_for_task(
        self,
        task:              str,
        token_count:       int  = 0,
        require_json_mode: bool = True,
        latency_priority:  bool = False,
        force_model:       Optional[str] = None,
        temperature:       float = 0.1,
    ):
        """
        Route and return a configured ChatGroq LLM instance.

        This wraps route() + get_llm() in one call for convenience.
        """
        from backend.services.agents.llm import get_llm
        model = self.route(
            task              = task,
            token_count       = token_count,
            require_json_mode = require_json_mode,
            latency_priority  = latency_priority,
            force_model       = force_model,
        )
        json_mode = require_json_mode and GROQ_MODELS.get(model, {}).get("supports_json", False)
        return get_llm(model=model, temp=temperature, json_mode=json_mode)

    # ------------------------------------------------------------------
    # Config management
    # ------------------------------------------------------------------

    def set_routing_config(self, config: ModelRoutingConfig) -> None:
        """Hot-swap the routing configuration."""
        self._config = config
        logger.info(
            "ModelRouter: config updated — token_threshold=%d fast=%s quality=%s enabled=%s",
            config.token_threshold, config.fast_model,
            config.quality_model, config.enabled,
        )

    def get_routing_config(self) -> ModelRoutingConfig:
        return self._config

    # ------------------------------------------------------------------
    # Explain / debug
    # ------------------------------------------------------------------

    def explain_routing(
        self,
        task:              str,
        token_count:       int  = 0,
        require_json_mode: bool = True,
        latency_priority:  bool = False,
    ) -> Dict:
        """
        Return a dict explaining the routing decision (no side effects).
        """
        return self._decide(task, token_count, require_json_mode, latency_priority)

    def routing_history(self) -> List[Dict]:
        """Return the last 1000 routing decisions."""
        return list(self._route_history)

    def routing_stats(self) -> Dict:
        """Aggregate routing statistics."""
        from collections import Counter
        model_counts = Counter(r["model"] for r in self._route_history)
        reason_counts = Counter(r["reason"] for r in self._route_history)
        return {
            "total_routes": len(self._route_history),
            "by_model":     dict(model_counts),
            "by_reason":    dict(reason_counts),
        }

    # ------------------------------------------------------------------
    # Decision logic
    # ------------------------------------------------------------------

    def _decide(
        self,
        task:              str,
        token_count:       int,
        require_json_mode: bool,
        latency_priority:  bool,
    ) -> Dict:
        """Internal routing logic. Returns a dict with model + reason."""
        cfg = self._config

        # 1. JSON mode required → must use JSON-capable model
        if require_json_mode:
            model  = cfg.json_model
            reason = "json-mode-required"
            return {"task": task, "model": model, "reason": reason,
                    "token_count": token_count}

        # 2. Latency priority → always use fast model
        if latency_priority:
            model  = cfg.fast_model
            reason = "latency-priority"
            return {"task": task, "model": model, "reason": reason,
                    "token_count": token_count}

        # 3. Quality-required tasks → always use quality model
        if task in cfg.quality_required_tasks:
            model  = cfg.quality_model
            reason = "quality-required-task"
            return {"task": task, "model": model, "reason": reason,
                    "token_count": token_count}

        # 4. Latency-sensitive tasks → always use fast model
        if task in cfg.latency_sensitive_tasks:
            model  = cfg.fast_model
            reason = "latency-sensitive-task"
            return {"task": task, "model": model, "reason": reason,
                    "token_count": token_count}

        # 5. Token size threshold
        if token_count <= cfg.token_threshold:
            model  = cfg.fast_model
            reason = f"token-count-{token_count}-below-threshold-{cfg.token_threshold}"
        else:
            model  = cfg.quality_model
            reason = f"token-count-{token_count}-above-threshold-{cfg.token_threshold}"

        return {"task": task, "model": model, "reason": reason,
                "token_count": token_count}


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------

model_router = ModelRouter()
