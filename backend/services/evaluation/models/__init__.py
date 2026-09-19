"""
evaluation/models/__init__.py

Model Benchmarking System for Phase 7.

Compare different LLM models:
- GPT-4o
- GPT-4o-mini
- Claude 3.5 Sonnet
- Claude 3 Haiku
- etc.

Generate comparison reports.
"""

from __future__ import annotations

from .benchmark import ModelConfig, ModelBenchmark, get_all_models, get_model_by_name

__all__ = [
    "ModelConfig",
    "ModelBenchmark",
    "get_all_models",
    "get_model_by_name",
]
