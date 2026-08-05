"""
evaluation/metrics/__init__.py

Evaluation Metrics Module for Phase 7.

Contains:
- Speech Metrics (WER, Speaker Attribution)
- OCR Metrics (Precision, Recall, Accuracy)
- RAG Metrics (Precision, Recall, Context Relevance)
- LLM Quality Metrics (Relevance, Faithfulness, Hallucination)
- Performance Metrics (Latency, Token Usage, Cost)
"""

from __future__ import annotations

from .speech import SpeechMetrics
from .ocr import OCRMetrics
from .rag import RAGMetrics
from .llm_quality import LLMQualityMetrics
from .performance import PerformanceMetrics, PerformanceTracker
from .combined import CombinedMetrics

__all__ = [
    "SpeechMetrics",
    "OCRMetrics",
    "RAGMetrics",
    "LLMQualityMetrics",
    "PerformanceMetrics",
    "PerformanceTracker",
    "CombinedMetrics",
]