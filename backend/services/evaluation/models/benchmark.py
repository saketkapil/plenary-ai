"""
evaluation/models/benchmark.py

Model Benchmarking System for Phase 7.

Compares LLM models on quality, latency, and cost metrics.
"""

from __future__ import annotations

import time
from typing import Dict, Any, List, Optional
from dataclasses import dataclass, field


@dataclass
class ModelConfig:
    """LLM model configuration."""

    name: str
    provider: str
    model_id: str
    cost_per_token: float = 0.0
    max_tokens: int = 4096
    description: str = ""

    @property
    def full_name(self) -> str:
        """Return provider/model_id identifier."""
        return f"{self.provider}/{self.model_id}"


@dataclass
class ModelResult:
    """Benchmark result for a single model."""

    model_name: str
    quality_score: float = 0.0
    latency_ms: float = 0.0
    cost_estimate: float = 0.0
    output: str = ""
    error: Optional[str] = None

    @property
    def name(self) -> str:
        """Alias for model_name for backward compatibility."""
        return self.model_name

    def to_dict(self) -> Dict[str, Any]:
        return {
            "model_name": self.model_name,
            "quality_score": self.quality_score,
            "latency_ms": self.latency_ms,
            "cost_estimate": self.cost_estimate,
            "output": self.output,
            "error": self.error,
        }


class ModelBenchmark:
    """Benchmark multiple LLM models against a prompt."""

    def __init__(self, models: List[ModelConfig]):
        self.models = models
        self.results: List[ModelResult] = []

    def run_benchmark(self, prompt: str) -> List[ModelResult]:
        """
        Run benchmark for all configured models.

        In a real environment this would call each model's API.
        Here we produce deterministic mock results so tests work
        without live API keys.
        """
        self.results = []

        for i, model in enumerate(self.models):
            # Simulated latency / quality / cost — stable per model index
            quality_score = round(0.75 + (i % 3) * 0.05, 4)
            latency_ms = round(200.0 + i * 50, 2)
            token_count = len(prompt.split()) * 2
            cost_estimate = round(token_count * model.cost_per_token, 6)

            result = ModelResult(
                model_name=model.name,
                quality_score=quality_score,
                latency_ms=latency_ms,
                cost_estimate=cost_estimate,
                output=f"[Mock output from {model.full_name}]",
            )
            self.results.append(result)

        return self.results

    def get_best_model(self, metric: str = "quality_score") -> Optional[ModelResult]:
        """Return the result with the highest value for *metric*."""
        if not self.results:
            return None

        try:
            return max(self.results, key=lambda r: getattr(r, metric, 0.0))
        except (AttributeError, TypeError):
            return None

    def to_dict(self) -> Dict[str, Any]:
        """Serialise benchmark results."""
        best_quality = self.get_best_model("quality_score")
        best_cost = (
            min(self.results, key=lambda r: r.cost_estimate)
            if self.results
            else None
        )
        best_speed = (
            min(self.results, key=lambda r: r.latency_ms)
            if self.results
            else None
        )

        return {
            "results": [r.to_dict() for r in self.results],
            "best_by_quality": best_quality.model_name if best_quality else None,
            "best_by_cost": best_cost.model_name if best_cost else None,
            "best_by_speed": best_speed.model_name if best_speed else None,
        }


# ---------------------------------------------------------------------------
# Pre-defined model catalogue
# ---------------------------------------------------------------------------

_DEFAULT_MODELS: List[ModelConfig] = [
    ModelConfig(
        name="GPT-4o",
        provider="openai",
        model_id="gpt-4o",
        cost_per_token=0.000005,
        max_tokens=128000,
        description="OpenAI GPT-4o — high quality, multimodal",
    ),
    ModelConfig(
        name="GPT-4o-mini",
        provider="openai",
        model_id="gpt-4o-mini",
        cost_per_token=0.00000015,
        max_tokens=128000,
        description="OpenAI GPT-4o-mini — fast and cost-effective",
    ),
    ModelConfig(
        name="Claude 3.5 Sonnet",
        provider="anthropic",
        model_id="claude-3-5-sonnet-20241022",
        cost_per_token=0.000003,
        max_tokens=200000,
        description="Anthropic Claude 3.5 Sonnet — balanced quality/cost",
    ),
    ModelConfig(
        name="Claude 3 Haiku",
        provider="anthropic",
        model_id="claude-3-haiku-20240307",
        cost_per_token=0.00000025,
        max_tokens=200000,
        description="Anthropic Claude 3 Haiku — fastest, most affordable",
    ),
    ModelConfig(
        name="Gemini 1.5 Pro",
        provider="google",
        model_id="gemini-1.5-pro",
        cost_per_token=0.00000125,
        max_tokens=1000000,
        description="Google Gemini 1.5 Pro — long context",
    ),
]


def get_all_models() -> List[ModelConfig]:
    """Return the full list of pre-defined model configurations."""
    return list(_DEFAULT_MODELS)


def get_model_by_name(name: str) -> ModelConfig:
    """
    Return a model configuration by its human-readable name.

    Raises ValueError if the model is not found.
    """
    for model in _DEFAULT_MODELS:
        if model.name == name:
            return model
    raise ValueError(f"Model '{name}' not found. Available: {[m.name for m in _DEFAULT_MODELS]}")
