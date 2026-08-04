"""
evaluation/agents/decision.py

Decision Agent Evaluator for Phase 7.
"""

from __future__ import annotations

import re
from typing import Dict, Any, Optional, List
from dataclasses import dataclass

from .base import AgentEvaluator, EvaluationResult


class DecisionEvaluator(AgentEvaluator):
    """Evaluator for Decision agent."""
    
    def __init__(self):
        super().__init__("Decision")
    
    def evaluate_clarity(self, decisions: List[str]) -> float:
        """Evaluate clarity of decisions."""
        if not decisions:
            return 0.0
        
        total_score = 0.0
        
        for decision in decisions:
            # Check for decision indicators
            decision_indicators = [
                r"\b(decided|decision|agreed|resolved|approved)\b",
                r"\b(must|will|should)\b",
                r"\b(conclusion|result)\b",
            ]
            
            matches = sum(
                1 for pattern in decision_indicators
                if re.search(pattern, decision.lower())
            )
            
            total_score += matches / len(decision_indicators)
        
        return total_score / len(decisions)
    
    def evaluate_support(
        self,
        decisions: List[str],
        context: Optional[str] = None
    ) -> float:
        """Evaluate if decisions are supported by context."""
        if not decisions:
            return 0.0
        
        if not context:
            return 0.5  # Default score without context
        
        total_score = 0.0
        
        for decision in decisions:
            decision_words = set(decision.lower().split())
            context_words = set(context.lower().split())
            
            overlap = decision_words & context_words
            score = len(overlap) / len(decision_words) if decision_words else 0.0
            
            total_score += score
        
        return total_score / len(decisions)
    
    def evaluate_completeness(
        self,
        decisions: List[str],
        expected_decisions: Optional[List[str]] = None
    ) -> float:
        """Evaluate completeness of decisions."""
        if not decisions:
            return 0.0
        
        if not expected_decisions:
            # Fallback: check for decision completeness indicators
            completeness_indicators = [
                r"\b(why|because|due to|since)\b",
                r"\b(therefore|hence|thus)\b",
            ]
            
            matches = 0
            for decision in decisions:
                for pattern in completeness_indicators:
                    if re.search(pattern, decision.lower()):
                        matches += 1
                        break
            
            return matches / len(decisions)
        
        # Compare with expected
        decision_set = set(d.lower() for d in decisions)
        expected_set = set(e.lower() for e in expected_decisions)
        
        overlap = decision_set & expected_set
        return len(overlap) / len(expected_set) if expected_set else 0.0
    
    def evaluate(
        self,
        input_data: Dict[str, Any],
        output_data: Dict[str, Any],
        ground_truth: Optional[Dict[str, Any]] = None
    ) -> EvaluationResult:
        """Evaluate Decision agent output."""
        decisions = output_data.get("decisions", [])
        context = input_data.get("transcript", "")
        
        if not decisions:
            return EvaluationResult(
                agent_name=self.agent_name,
                score=0.0,
                passed=False,
                issues=["No decisions generated"]
            )
        
        clarity = self.evaluate_clarity(decisions)
        support = self.evaluate_support(decisions, context)
        completeness = self.evaluate_completeness(
            decisions,
            ground_truth.get("expected_decisions") if ground_truth else None
        )
        
        overall = (
            clarity * 0.40 +
            support * 0.30 +
            completeness * 0.30
        )
        
        issues = []
        if clarity < 0.5:
            issues.append("Decisions unclear")
        if support < 0.5:
            issues.append("Decisions not well-supported")
        if completeness < 0.5:
            issues.append("Decisions incomplete")
        
        return EvaluationResult(
            agent_name=self.agent_name,
            score=round(overall, 4),
            passed=self.is_pass(overall),
            metrics={
                "clarity": round(clarity, 4),
                "support": round(support, 4),
                "completeness": round(completeness, 4),
            },
            issues=issues,
            details={
                "num_decisions": len(decisions),
            }
        )