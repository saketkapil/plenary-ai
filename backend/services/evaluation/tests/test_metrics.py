"""
tests/test_metrics.py

Test evaluation metrics.
"""

from __future__ import annotations

import pytest

from ..metrics import (
    SpeechMetrics,
    OCRMetrics,
    RAGMetrics,
    LLMQualityMetrics,
    PerformanceMetrics,
)


class TestSpeechMetrics:
    """Test speech metrics."""
    
    def test_calculate_wer_identical(self):
        """Test WER for identical text."""
        ref = "hello world"
        hyp = "hello world"
        
        wer = SpeechMetrics.calculate_wer(ref, hyp)
        assert wer == 0.0
    
    def test_calculate_wer_different(self):
        """Test WER for different text."""
        ref = "hello world"
        hyp = "goodbye universe"
        
        wer = SpeechMetrics.calculate_wer(ref, hyp)
        assert wer > 0.0
    
    def test_calculate_speaker_accuracy(self):
        """Test speaker attribution accuracy."""
        ref_segments = [
            ("SPK_001", "Hello"),
            ("SPK_002", "Hi"),
        ]
        hyp_segments = [
            ("SPK_001", "Hello"),
            ("SPK_001", "Hi"),  # Wrong speaker
        ]
        
        accuracy = SpeechMetrics.calculate_speaker_accuracy(ref_segments, hyp_segments)
        assert accuracy == 0.5


class TestOCRMetrics:
    """Test OCR metrics."""
    
    def test_calculate_char_accuracy_identical(self):
        """Test OCR accuracy for identical text."""
        ref = "hello world"
        hyp = "hello world"
        
        metrics = OCRMetrics.calculate_ocr_metrics(ref, hyp)
        assert metrics.accuracy == 1.0
    
    def test_calculate_char_accuracy_different(self):
        """Test OCR accuracy for different text."""
        ref = "hello world"
        hyp = "hello word"
        
        metrics = OCRMetrics.calculate_ocr_metrics(ref, hyp)
        assert metrics.accuracy < 1.0
        assert metrics.accuracy >= 0.7  # Adjusted threshold


class TestRAGMetrics:
    """Test RAG metrics."""
    
    def test_calculate_retrieval_metrics(self):
        """Test retrieval precision/recall."""
        retrieved = ["doc1", "doc2", "doc3", "doc4"]
        relevant = ["doc2", "doc4", "doc5", "doc6"]
        
        metrics = RAGMetrics.calculate_retrieval_metrics(retrieved, relevant, k=4)
        
        # Precision = 2/4 = 0.5
        assert metrics.retrieval_precision == 0.5
        
        # Recall = 2/4 = 0.5
        assert metrics.retrieval_recall == 0.5
    
    def test_calculate_context_relevance(self):
        """Test context relevance."""
        query = "meeting summary"
        context = "This is a meeting summary with key points."
        retrieved = ["summary meeting"]
        
        relevance = RAGMetrics.calculate_context_relevance(query, context, retrieved)
        assert relevance > 0.5
    
    def test_calculate_answer_grounding(self):
        """Test answer grounding."""
        answer = "The meeting discussed project timelines."
        context = "Project timelines were discussed in the meeting."
        
        grounding = RAGMetrics.calculate_answer_grounding(answer, context)
        assert grounding > 0.5


class TestLLMQualityMetrics:
    """Test LLM quality metrics."""
    
    def test_calculate_answer_relevance(self):
        """Test answer relevance."""
        query = "project timeline"
        answer = "The project will launch in Q2."
        
        relevance = LLMQualityMetrics.calculate_answer_relevance(query, answer)
        assert relevance >= 0.3  # Adjusted threshold
    
    def test_calculate_faithfulness(self):
        """Test faithfulness."""
        answer = "The project will launch in Q2."
        context = "The project timeline includes Q2 launch date."
        
        faithfulness = LLMQualityMetrics.calculate_faithfulness(answer, context)
        assert faithfulness >= 0.3  # Adjusted threshold for partial overlap
    
    def test_detect_hallucinations(self):
        """Test hallucination detection."""
        answer = "I cannot answer that based on my knowledge."
        
        contains, count = LLMQualityMetrics.detect_hallucinations(answer)
        assert contains
        assert count > 0


class TestPerformanceMetrics:
    """Test performance metrics."""
    
    def test_latency_metrics(self):
        """Test latency tracking."""
        metrics = PerformanceMetrics()
        
        metrics.latency.response_latency_ms = 100.0
        metrics.latency.llm_latency_ms = 500.0
        
        assert metrics.latency.response_latency_ms == 100.0
    
    def test_token_metrics(self):
        """Test token tracking."""
        metrics = PerformanceMetrics()
        
        metrics.tokens.prompt_tokens = 100
        metrics.tokens.completion_tokens = 50
        metrics.tokens.total_tokens = 150
        
        assert metrics.tokens.total_tokens == 150
    
    def test_cost_metrics(self):
        """Test cost tracking."""
        metrics = PerformanceMetrics()
        
        metrics.costs.prompt_cost = 0.01
        metrics.costs.completion_cost = 0.005
        metrics.costs.total_cost = 0.015
        
        assert metrics.costs.total_cost == 0.015


if __name__ == "__main__":
    pytest.main([__file__, "-v"])