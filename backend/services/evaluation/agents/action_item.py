"""
evaluation/agents/action_item.py

Action Item Agent Evaluator for Phase 7.
"""

from __future__ import annotations

import re
from typing import Dict, Any, Optional, List
from dataclasses import dataclass

from .base import AgentEvaluator, EvaluationResult


class ActionItemEvaluator(AgentEvaluator):
    """Evaluator for Action Item agent."""
    
    def __init__(self):
        super().__init__("Action Item")
    
    def evaluate_clarity(self, action_items: List[str]) -> float:
        """Evaluate clarity of action items."""
        if not action_items:
            return 0.0
        
        total_score = 0.0
        
        for item in action_items:
            # Check for action verbs
            action_verbs = ["assign", "create", "review", "schedule", "prepare", 
                           "deliver", "complete", "submit", "discuss", "implement"]
            
            has_action_verb = any(verb in item.lower() for verb in action_verbs)
            
            # Check for clear task
            has_clear_task = len(item.split()) >= 3
            
            # Check for specific details
            has_details = bool(re.search(r"\b(due|deadline|by|before)\b", item.lower()))
            
            item_score = (has_action_verb + has_clear_task + has_details) / 3
            total_score += item_score
        
        return total_score / len(action_items)
    
    def evaluate_actionability(self, action_items: List[str]) -> float:
        """Evaluate actionability of items."""
        if not action_items:
            return 0.0
        
        total_score = 0.0
        
        for item in action_items:
            # Check for owner mention
            has_owner = bool(re.search(r"\b(by|to|for)\b", item.lower()))
            
            # Check for time reference
            has_time = bool(re.search(r"\b(today|tomorrow|week|month|day)\b", item.lower()))
            
            # Check for specific deliverable
            has_deliverable = any(
                word in item.lower() 
                for word in ["report", "document", "meeting", "call", "email", "presentation"]
            )
            
            item_score = (has_owner + has_time + has_deliverable) / 3
            total_score += item_score
        
        return total_score / len(action_items)
    
    def evaluate_completeness(
        self,
        action_items: List[str],
        expected_items: Optional[List[str]] = None
    ) -> float:
        """Evaluate completeness of action items."""
        if not action_items:
            return 0.0
        
        if not expected_items:
            # Fallback: check minimum requirements
            min_requirements = [
                r"\b(who|what|when)\b",
                r"\b(action|task|item)\b",
            ]
            
            matches = 0
            for item in action_items:
                for pattern in min_requirements:
                    if re.search(pattern, item.lower()):
                        matches += 1
                        break
            
            return matches / (len(action_items) * len(min_requirements))
        
        # Compare with expected
        item_set = set(ai.lower() for ai in action_items)
        expected_set = set(e.lower() for e in expected_items)
        
        overlap = item_set & expected_set
        return len(overlap) / len(expected_set) if expected_set else 0.0
    
    def evaluate_owner_assignment(self, action_items: List[str]) -> float:
        """Evaluate if owners are assigned to actions."""
        if not action_items:
            return 0.0
        
        owners_pattern = r"\b(who|assign|responsible|负责人|owner)\b"
        
        items_with_owners = sum(
            1 for item in action_items 
            if re.search(owners_pattern, item.lower())
        )
        
        return items_with_owners / len(action_items)
    
    def evaluate(
        self,
        input_data: Dict[str, Any],
        output_data: Dict[str, Any],
        ground_truth: Optional[Dict[str, Any]] = None
    ) -> EvaluationResult:
        """Evaluate Action Item agent output."""
        action_items = output_data.get("action_items", [])
        
        if not action_items:
            return EvaluationResult(
                agent_name=self.agent_name,
                score=0.0,
                passed=False,
                issues=["No action items generated"]
            )
        
        clarity = self.evaluate_clarity(action_items)
        actionability = self.evaluate_actionability(action_items)
        completeness = self.evaluate_completeness(
            action_items,
            ground_truth.get("expected_action_items") if ground_truth else None
        )
        owner_assignment = self.evaluate_owner_assignment(action_items)
        
        overall = (
            clarity * 0.40 +
            actionability * 0.30 +
            completeness * 0.20 +
            owner_assignment * 0.10
        )
        
        issues = []
        if clarity < 0.5:
            issues.append("Action items unclear")
        if actionability < 0.5:
            issues.append("Action items not actionable")
        if completeness < 0.5:
            issues.append("Action items incomplete")
        if owner_assignment < 0.3:
            issues.append("Missing owner assignments")
        
        return EvaluationResult(
            agent_name=self.agent_name,
            score=round(overall, 4),
            passed=self.is_pass(overall),
            metrics={
                "clarity": round(clarity, 4),
                "actionability": round(actionability, 4),
                "completeness": round(completeness, 4),
                "owner_assignment": round(owner_assignment, 4),
            },
            issues=issues,
            details={
                "num_action_items": len(action_items),
            }
        )