"""
evaluation/agents/follow_up.py

Follow-up Agent Evaluator for Phase 7.
"""

from __future__ import annotations

import re
from typing import Dict, Any, Optional, List
from dataclasses import dataclass

from .base import AgentEvaluator, EvaluationResult


class FollowUpEvaluator(AgentEvaluator):
    """Evaluator for Follow-up agent."""
    
    def __init__(self):
        super().__init__("Follow-up")
    
    def evaluate_promptness(self, follow_ups: List[str]) -> float:
        """Evaluate follow-up promptness."""
        if not follow_ups:
            return 0.0
        
        # Check for time-bound follow-ups
        time_keywords = ["tomorrow", "next", "soon", "ASAP", "immediately", " shortly"]
        
        time_bounded = 0
        for fu in follow_ups:
            if any(kw in fu.lower() for kw in time_keywords):
                time_bounded += 1
        
        return time_bounded / len(follow_ups)
    
    def evaluate_relevance(
        self,
        follow_ups: List[str],
        context: Optional[str] = None
    ) -> float:
        """Evaluate follow-up relevance."""
        if not follow_ups:
            return 0.0
        
        if not context:
            return 0.5  # Default without context
        
        context_words = set(context.lower().split())
        
        total_score = 0.0
        for fu in follow_ups:
            fu_words = set(fu.lower().split())
            overlap = fu_words & context_words
            
            score = len(overlap) / len(fu_words) if fu_words else 0.0
            total_score += score
        
        return total_score / len(follow_ups)
    
    def evaluate_completeness(
        self,
        follow_ups: List[str],
        expected_follow_ups: Optional[List[str]] = None
    ) -> float:
        """Evaluate follow-up completeness."""
        if not follow_ups:
            return 0.0
        
        if not expected_follow_ups:
            # Check for action-oriented follow-ups
            action_verbs = ["send", "share", "schedule", "discuss", "review", "follow"]
            
            action_count = 0
            for fu in follow_ups:
                if any(verb in fu.lower() for verb in action_verbs):
                    action_count += 1
            
            return action_count / len(follow_ups)
        
        # Compare with expected
        fu_set = set(fu.lower() for fu in follow_ups)
        expected_set = set(e.lower() for e in expected_follow_ups)
        
        overlap = fu_set & expected_set
        return len(overlap) / len(expected_set) if expected_set else 0.0
    
    def evaluate_owner_assignment(self, follow_ups: List[str]) -> float:
        """Evaluate owner assignment in follow-ups."""
        if not follow_ups:
            return 0.0
        
        owner_keywords = ["I will", "you should", "they must", "we need", "assign"]
        
        with_owner = 0
        for fu in follow_ups:
            if any(kw in fu.lower() for kw in owner_keywords):
                with_owner += 1
        
        return with_owner / len(follow_ups)
    
    def evaluate(
        self,
        input_data: Dict[str, Any],
        output_data: Dict[str, Any],
        ground_truth: Optional[Dict[str, Any]] = None
    ) -> EvaluationResult:
        """Evaluate Follow-up agent output."""
        follow_ups = output_data.get("follow_ups", [])
        
        if not follow_ups:
            return EvaluationResult(
                agent_name=self.agent_name,
                score=0.0,
                passed=False,
                issues=["No follow-up items generated"]
            )
        
        promptness = self.evaluate_promptness(follow_ups)
        relevance = self.evaluate_relevance(
            follow_ups,
            input_data.get("transcript", "")
        )
        completeness = self.evaluate_completeness(
            follow_ups,
            ground_truth.get("expected_follow_ups") if ground_truth else None
        )
        owner_assignment = self.evaluate_owner_assignment(follow_ups)
        
        overall = (
            promptness * 0.30 +
            relevance * 0.30 +
            completeness * 0.20 +
            owner_assignment * 0.20
        )
        
        issues = []
        if promptness < 0.3:
            issues.append("Follow-ups not time-bound")
        if relevance < 0.5:
            issues.append("Follow-ups not relevant")
        if completeness < 0.5:
            issues.append("Follow-ups incomplete")
        if owner_assignment < 0.3:
            issues.append("Missing owner assignments")
        
        return EvaluationResult(
            agent_name=self.agent_name,
            score=round(overall, 4),
            passed=self.is_pass(overall),
            metrics={
                "promptness": round(promptness, 4),
                "relevance": round(relevance, 4),
                "completeness": round(completeness, 4),
                "owner_assignment": round(owner_assignment, 4),
            },
            issues=issues,
            details={
                "num_follow_ups": len(follow_ups),
            }
        )