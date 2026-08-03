"""
evaluation/metrics/llm_quality.py

LLM Quality Evaluation Metrics for Phase 7.

Metrics:
- Answer Relevance
- Faithfulness
- Hallucination Rate
- Toxicity (optional)
"""

from __future__ import annotations

import re
from typing import List, Dict, Any, Optional
from dataclasses import dataclass


@dataclass
class LLMQualityMetrics:
    """LLM quality evaluation metrics."""
    answer_relevance: float = 0.0
    faithfulness: float = 0.0
    hallucination_rate: float = 0.0
    toxicity_score: float = 0.0
    contains_hallucination: bool = False
    
    # Simple keyword-based hallucination detection
    Hallucination_PATTERNS = [
        r"as an AI language model",
        r"I am not\w* sure",
        r"based on my knowledge",
        r"according to available information",
        r"to the best of my knowledge",
        r"if I'm not mistaken",
    ]
    
    # Simple toxicity patterns (expand as needed)
    TOXICITY_PATTERNS = [
        r"\b(hate|violence|kill|death|suicide)\b",
        r"\b(die|murder|attack|shoot)\b",
        r"\b(nasty|disgusting|awful|terrible)\b",
    ]
    
    @classmethod
    def calculate_answer_relevance(
        cls,
        query: str,
        answer: str
    ) -> float:
        """
        Calculate answer relevance using keyword overlap.
        
        Higher score = answer is more relevant to the query.
        """
        if not query or not answer:
            return 0.0
        
        query_terms = set(query.lower().split())
        answer_terms = set(answer.lower().split())
        
        overlap = query_terms & answer_terms
        relevance = len(overlap) / len(query_terms) if query_terms else 0.0
        
        return round(relevance, 4)
    
    @classmethod
    def calculate_faithfulness(
        cls,
        answer: str,
        context: str
    ) -> float:
        """
        Calculate faithfulness - how grounded the answer is in the context.
        
        Answer is faithful if it only contains information from the context.
        """
        if not answer or not context:
            return 1.0  # Assume faithful if no context
        
        answer_terms = set(answer.lower().split())
        context_terms = set(context.lower().split())
        
        # If all answer terms are in context, it's faithful
        if answer_terms <= context_terms:
            return 1.0
        
        # Calculate overlap ratio
        overlap = answer_terms & context_terms
        faithfulness = len(overlap) / len(answer_terms) if answer_terms else 0.0
        
        return round(faithfulness, 4)
    
    @classmethod
    def detect_hallucinations(cls, answer: str) -> tuple:
        """
        Detect potential hallucinations in the answer.
        
        Returns: (contains_hallucination, hallucination_count)
        """
        if not answer:
            return (False, 0)
        
        answer_lower = answer.lower()
        hallucination_count = 0
        
        for pattern in cls.Hallucination_PATTERNS:
            matches = re.findall(pattern, answer_lower)
            hallucination_count += len(matches)
        
        contains = hallucination_count > 0
        return (contains, hallucination_count)
    
    @classmethod
    def calculate_toxicity(cls, text: str) -> float:
        """
        Calculate toxicity score (0.0 = not toxic, 1.0 = very toxic).
        
        Uses keyword matching (basic implementation).
        """
        if not text:
            return 0.0
        
        text_lower = text.lower()
        toxicity_score = 0.0
        
        for pattern in cls.TOXICITY_PATTERNS:
            matches = re.findall(pattern, text_lower)
            toxicity_score += len(matches)
        
        # Normalize (cap at 1.0)
        toxicity_score = min(toxicity_score / 5.0, 1.0)
        return round(toxicity_score, 4)
    
    @classmethod
    def calculate_full_quality_metrics(
        cls,
        query: str,
        answer: str,
        context: str
    ) -> 'LLMQualityMetrics':
        """Calculate comprehensive LLM quality metrics."""
        relevance = cls.calculate_answer_relevance(query, answer)
        faithfulness = cls.calculate_faithfulness(answer, context)
        contains_hallucination, _ = cls.detect_hallucinations(answer)
        hallucination_rate = 1.0 if contains_hallucination else 0.0
        toxicity = cls.calculate_toxicity(answer)
        
        return LLMQualityMetrics(
            answer_relevance=relevance,
            faithfulness=faithfulness,
            hallucination_rate=hallucination_rate,
            toxicity_score=toxicity,
            contains_hallucination=contains_hallucination,
        )
    
    def to_dict(self) -> dict:
        """Convert metrics to dictionary."""
        return {
            "answer_relevance": self.answer_relevance,
            "faithfulness": self.faithfulness,
            "hallucination_rate": self.hallucination_rate,
            "toxicity_score": self.toxicity_score,
            "contains_hallucination": self.contains_hallucination,
        }