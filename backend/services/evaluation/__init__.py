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

from .datasets import (
    BenchmarkMeeting,
    Speaker,
    TranscriptSegment,
    get_all_benchmarks,
    create_short_meeting,
    create_long_meeting,
    create_noisy_meeting,
    create_technical_meeting,
    create_business_meeting,
    create_multi_speaker_meeting,
    create_ocr_heavy_meeting,
    create_mixed_language_meeting,
)
from .metrics import (
    SpeechMetrics,
    OCRMetrics,
    RAGMetrics,
    LLMQualityMetrics,
    PerformanceMetrics,
    PerformanceTracker,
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
    "Speaker",
    "TranscriptSegment",
    "get_all_benchmarks",
    "create_short_meeting",
    "create_long_meeting",
    "create_noisy_meeting",
    "create_technical_meeting",
    "create_business_meeting",
    "create_multi_speaker_meeting",
    "create_ocr_heavy_meeting",
    "create_mixed_language_meeting",
    # Metrics
    "SpeechMetrics",
    "OCRMetrics",
    "RAGMetrics",
    "LLMQualityMetrics",
    "PerformanceMetrics",
    "PerformanceTracker",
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