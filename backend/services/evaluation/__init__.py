"""
evaluation/__init__.py

Phase 7: AI Evaluation & Benchmarking Framework

This package provides comprehensive evaluation, benchmarking, and monitoring
capabilities for the Meeting Intelligence System.

Modules:
  datasets   - Golden benchmark datasets for testing
  metrics    - Evaluation metrics (WER, RAG, LLM quality, etc.)
  agents     - Agent-specific evaluators
  prompts    - Prompt benchmarking system
  models     - Model benchmarking system
  reports    - Benchmark report generation
  tests      - Automated evaluation test suite
"""

from __future__ import annotations

from .datasets import BenchmarkMeeting, get_all_benchmarks
from .metrics import (
    SpeechMetrics,
    OCRMetrics,
    RAGMetrics,
    LLMQualityMetrics,
    PerformanceMetrics,
    CombinedMetrics,
)
from .agents import (
    AgentEvaluator,
    EvaluationResult,
    SummarizerEvaluator,
    ActionItemEvaluator,
    DecisionEvaluator,
    RiskEvaluator,
    QAEvaluator,
    FollowUpEvaluator,
    SupervisorEvaluator,
)
from .models import (
    ModelConfig,
    get_all_models,
    ModelBenchmark,
)
from .prompts import PromptBenchmark
from .reports import BenchmarkReport, BenchmarkReportGenerator

__all__ = [
    # Datasets
    "BenchmarkMeeting",
    "get_all_benchmarks",
    # Metrics
    "SpeechMetrics",
    "OCRMetrics",
    "RAGMetrics",
    "LLMQualityMetrics",
    "PerformanceMetrics",
    "CombinedMetrics",
    # Agents
    "AgentEvaluator",
    "EvaluationResult",
    "SummarizerEvaluator",
    "ActionItemEvaluator",
    "DecisionEvaluator",
    "RiskEvaluator",
    "QAEvaluator",
    "FollowUpEvaluator",
    "SupervisorEvaluator",
    # Models
    "ModelConfig",
    "get_all_models",
    "ModelBenchmark",
    # Prompts
    "PromptBenchmark",
    # Reports
    "BenchmarkReport",
    "BenchmarkReportGenerator",
]