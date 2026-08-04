"""
evaluation/agents/risk.py

Risk Agent Evaluator for Phase 7.
"""

from __future__ import annotations

import re
from typing import Dict, Any, Optional, List
from dataclasses import dataclass

from .base import AgentEvaluator, EvaluationResult


class RiskEvaluator(AgentEvaluator):
    """Evaluator for Risk agent."""
    
    def __init__(self):
        super().__init__("Risk")
    
    def evaluate_severity_identification(
        self,
        risks: List[str]
    ) -> float:
        """Evaluate severity identification."""
        if not risks:
            return 0.0
        
        severity_indicators = [
            r"\b(critical|severe|urgent|high priority)\b",
            r"\b(major|significant|serious)\b",
            r"\b(potential|possible|risk)\b",
            r"\b(issue|concern|problem)\b",
        ]
        
        total_score = 0.0
        for risk in risks:
            matches = sum(
                1 for pattern in severity_indicators
                if re.search(pattern, risk.lower())
            )
            total_score += matches / len(severity_indicators)
        
        return total_score / len(risks)
    
    def evaluate_mitigation(
        self,
        risks: List[Dict[str, Any]]
    ) -> float:
        """Evaluate mitigation suggestions."""
        if not risks:
            return 0.0
        
        total_score = 0.0
        for risk in risks:
            mitigation = risk.get("mitigation", "")
            if mitigation:
                total_score += 1.0
        
        return total_score / len(risks)
    
    def evaluate_likelihood(
        self,
        risks: List[Dict[str, Any]]
    ) -> float:
        """Evaluate likelihood assessment."""
        if not risks:
            return 0.0
        
        likelihood_keywords = ["likely", "unlikely", "possible", "probable", "low", "high"]
        total_score = 0.0
        
        for risk in risks:
            risk_text = f"{risk.get('risk', '')} {risk.get('description', '')}".lower()
            has_likelihood = any(kw in risk_text for kw in likelihood_keywords)
            total_score += 1.0 if has_likelihood else 0.5
        
        return total_score / len(risks)
    
    def evaluate_completeness(
        self,
        risks: List[Dict[str, Any]],
        expected_risks: Optional[List[str]] = None
    ) -> float:
        """Evaluate risk completeness."""
        if not risks:
            return 0.0
        
        if not expected_risks:
            # Check for minimum risk information
            min_fields = ["risk", "description"]
            completeness = 0.0
            for risk in risks:
                if all(k in risk for k in min_fields):
                    completeness += 1.0
            return completeness / len(risks)
        
        # Compare with expected
        risk_set = set(r.get("risk", "").lower() for r in risks)
        expected_set = set(expected_risks)
        
        overlap = risk_set & expected_set
        return len(overlap) / len(expected_set) if expected_set else 0.0
    
    def evaluate(
        self,
        input_data: Dict[str, Any],
        output_data: Dict[str, Any],
        ground_truth: Optional[Dict[str, Any]] = None
    ) -> EvaluationResult:
        """Evaluate Risk agent output."""
        risks = output_data.get("risks", [])
        
        if not risks:
            return EvaluationResult(
                agent_name=self.agent_name,
                score=0.0,
                passed=False,
                issues=["No risks identified"]
            )
        
        # Handle both list of strings and list of dicts
        if isinstance(risks[0], str):
            risks = [{"risk": r, "description": ""} for r in risks]
        
        severity = self.evaluate_severity_identification([r.get("risk", "") for r in risks])
        mitigation = self.evaluate_mitigation(risks)
        likelihood = self.evaluate_likelihood(risks)
        completeness = self.evaluate_completeness(risks, ground_truth.get("expected_risks") if ground_truth else None)
        
        overall = (
            severity * 0.40 +
            mitigation * 0.30 +
            likelihood * 0.20 +
            completeness * 0.10
        )
        
        issues = []
        if severity < 0.5:
            issues.append("Risk severity not well-identified")
        if mitigation < 0.5:
            issues.append("Missing mitigation strategies")
        if likelihood < 0.5:
            issues.append("Missing likelihood assessments")
        if completeness < 0.5:
            issues.append("Risks incomplete")
        
        return EvaluationResult(
            agent_name=self.agent_name,
            score=round(overall, 4),
            passed=self.is_pass(overall),
            metrics={
                "severity_identification": round(severity, 4),
                "mitigation_suggestions": round(mitigation, 4),
                "likelihood": round(likelihood, 4),
                "completeness": round(completeness, 4),
            },
            issues=issues,
            details={
                "num_risks": len(risks),
            }
        )