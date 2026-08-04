"""
evaluation/prompts/__init__.py

Prompt Benchmarking System for Phase 7.

Compare:
- Prompt Version 1
- Prompt Version 2
- Compressed Prompt
- Optimized Prompt

Generate comparison reports.
"""

from __future__ import annotations

from .benchmark import PromptBenchmark, PromptVersion, create_default_prompts

__all__ = [
    "PromptBenchmark",
    "PromptVersion",
    "create_default_prompts",
]