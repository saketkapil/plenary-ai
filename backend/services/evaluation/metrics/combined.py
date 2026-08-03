"""
evaluation/metrics/combined.py

Combined Metrics for Phase 7.

Utility functions to combine multiple metric types into comprehensive scores.
"""

from __future__ import annotations

from typing import Dict, Any
from dataclasses import dataclass

from .speech import SpeechMetrics
from .ocr import OCRMetrics
from .rag import RAGMetrics
from .llm_quality import LLMQualityMetrics
from .performance import PerformanceMetrics


@dataclass
class CombinedMetrics:
    """Combined evaluation metrics."""
    speech: SpeechMetrics
    ocr: OCRMetrics
    rag: RAGMetrics
    llm_quality: LLMQualityMetrics
    performance: PerformanceMetrics
    overall_score: float = 0.0
    
    def calculate_overall_score(self) -> float:
        """
        Calculate overall AI evaluation score.
        
        Weights:
        - Speech quality: 20%
        - OCR quality: 15%
        - RAG quality: 25%
        - LLM quality: 30%
        - Performance: 10%
        """
        # Speech score (1 - WER since lower WER is better)
        speech_score = max(0, 1 - self.speech.wer) * 100
        
        # OCR score
        ocr_score = self.ocr.accuracy * 100
        
        # RAG score (average of metrics)
        rag_precision = self.rag.retrieval_precision * 100
        rag_recall = self.rag.retrieval_recall * 100
        rag_relevance = self.rag.context_relevance * 100
        rag_grounding = self.rag.answer_grounding * 100
        rag_score = (rag_precision + rag_recall + rag_relevance + rag_grounding) / 4
        
        # LLM quality score (1 - hallucination)
        llm_relevance = self.llm_quality.answer_relevance * 100
        llm_faithfulness = self.llm_quality.faithfulness * 100
        llm_toxicity = (1 - self.llm_quality.toxicity_score) * 100
        llm_score = (llm_relevance + llm_faithfulness + llm_toxicity) / 3
        
        # Performance score (inverse of latency)
        total_latency = self.performance.latency.total_latency_ms
        # Score: 100 for <1s, decreasing for longer times
        perf_score = min(100, 100 / (1 + total_latency / 1000))
        
        # Weighted average
        self.overall_score = (
            speech_score * 0.20 +
            ocr_score * 0.15 +
            rag_score * 0.25 +
            llm_score * 0.30 +
            perf_score * 0.10
        )
        
        return round(self.overall_score, 2)
    
    def to_dict(self) -> dict:
        """Convert combined metrics to dictionary."""
        return {
            "speech": self.speech.to_dict(),
            "ocr": self.ocr.to_dict(),
            "rag": self.rag.to_dict(),
            "llm_quality": self.llm_quality.to_dict(),
            "performance": self.performance.to_dict(),
            "overall_score": self.overall_score,
        }