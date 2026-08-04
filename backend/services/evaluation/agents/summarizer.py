"""
evaluation/agents/summarizer.py

Summarizer Agent Evaluator for Phase 7.
"""

from __future__ import annotations

import re
from typing import Dict, Any, Optional, List
from dataclasses import dataclass

from .base import AgentEvaluator, EvaluationResult


@dataclass
class SummaryEvaluation:
    """Detailed summary evaluation metrics."""
    coherence_score: float = 0.0
    completeness_score: float = 0.0
    accuracy_score: float = 0.0
    brevity_score: float = 0.0
    overall_score: float = 0.0


class SummarizerEvaluator(AgentEvaluator):
    """Evaluator for Summarizer agent."""
    
    def __init__(self):
        super().__init__("Summarizer")
    
    def evaluate_coherence(self, summary: str) -> float:
        """Evaluate summary coherence."""
        if not summary:
            return 0.0
        
        # Check sentence structure
        sentences = [s.strip() for s in re.split(r'[.!?]+', summary) if s.strip()]
        
        if len(sentences) == 0:
            return 0.0
        
        # Average sentence length (optimal: 15-25 words)
        avg_length = sum(len(s.split()) for s in sentences) / len(sentences)
        
        if 15 <= avg_length <= 25:
            return 1.0
        elif avg_length < 15:
            return 0.7
        else:
            return max(0.0, 1.0 - (avg_length - 25) / 25)
    
    def evaluate_completeness(
        self,
        summary: str,
        original: Optional[str] = None
    ) -> float:
        """Evaluate summary completeness."""
        if not summary:
            return 0.0
        
        # Extract key information indicators
        required_elements = [
            r"\b(main|key|primary)\b",
            r"\b(important|significant)\b",
            r"\b(overall|summary)\b",
            r"\b(conclusion|result)\b",
        ]
        
        matches = 0
        for pattern in required_elements:
            if re.search(pattern, summary.lower()):
                matches += 1
        
        return matches / len(required_elements)
    
    def evaluate_accuracy(
        self,
        summary: str,
        ground_truth: Optional[str] = None
    ) -> float:
        """Evaluate summary accuracy against ground truth."""
        if not ground_truth:
            # Fallback: check for hallucination indicators
            hallucination_patterns = [
                r"\b(as an AI)\b",
                r"\bI believe\b",
                r"\bI think\b",
                r"\baccording to\b",
            ]
            
            hallucination_count = 0
            for pattern in hallucination_patterns:
                if re.search(pattern, summary.lower()):
                    hallucination_count += 1
            
            # Penalize hallucinations
            return max(0.0, 1.0 - hallucination_count * 0.2)
        
        # Compare with ground truth
        summary_set = set(summary.lower().split())
        ground_set = set(ground_truth.lower().split())
        
        overlap = summary_set & ground_set
        return len(overlap) / len(ground_set) if ground_set else 0.0
    
    def evaluate_brevity(self, summary: str) -> float:
        """Evaluate summary brevity."""
        if not summary:
            return 0.0
        
        word_count = len(summary.split())
        
        # Optimal: 50-150 words for meeting summary
        if 50 <= word_count <= 150:
            return 1.0
        elif word_count < 50:
            return max(0.0, 0.5 + word_count / 100)
        else:
            return max(0.0, 1.0 - (word_count - 150) / 150)
    
    def evaluate(
        self,
        input_data: Dict[str, Any],
        output_data: Dict[str, Any],
        ground_truth: Optional[Dict[str, Any]] = None
    ) -> EvaluationResult:
        """Evaluate Summarizer agent output."""
        summary = output_data.get("summary", "")
        
        if not summary:
            return EvaluationResult(
                agent_name=self.agent_name,
                score=0.0,
                passed=False,
                issues=["No summary generated"]
            )
        
        coherence = self.evaluate_coherence(summary)
        completeness = self.evaluate_completeness(summary, input_data.get("transcript"))
        accuracy = self.evaluate_accuracy(summary, ground_truth.get("expected_summary") if ground_truth else None)
        brevity = self.evaluate_brevity(summary)
        
        # Weighted score
        overall = (
            coherence * 0.30 +
            completeness * 0.30 +
            accuracy * 0.20 +
            brevity * 0.20
        )
        
        issues = []
        if coherence < 0.5:
            issues.append("Summary lacks coherence")
        if completeness < 0.5:
            issues.append("Summary lacks key information")
        if accuracy < 0.5:
            issues.append("Summary accuracy low")
        if brevity < 0.5:
            issues.append("Summary is too long or too short")
        
        return EvaluationResult(
            agent_name=self.agent_name,
            score=round(overall, 4),
            passed=self.is_pass(overall),
            metrics={
                "coherence": round(coherence, 4),
                "completeness": round(completeness, 4),
                "accuracy": round(accuracy, 4),
                "brevity": round(brevity, 4),
            },
            issues=issues,
            details={
                "summary_length_words": len(summary.split()),
                "summary_length_chars": len(summary),
            }
        )