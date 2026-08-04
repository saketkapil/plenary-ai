"""
evaluation/agents/supervisor.py

Supervisor Agent Evaluator for Phase 7.
"""

from __future__ import annotations

import re
from typing import Dict, Any, Optional, List
from dataclasses import dataclass

from .base import AgentEvaluator, EvaluationResult


class SupervisorEvaluator(AgentEvaluator):
    """Evaluator for Supervisor agent."""
    
    def __init__(self):
        super().__init__("Supervisor")
    
    def evaluate_coordination(
        self,
        coordination_log: Dict[str, Any]
    ) -> float:
        """Evaluate coordination effectiveness."""
        if not coordination_log:
            return 0.0
        
        coordination_indicators = [
            r"\b(delegat|assign|triage)\b",
            r"\b(coordination|orchestrat|manag)\b",
            r"\b(progress|status|update)\b",
        ]
        
        total_score = 0.0
        for key, value in coordination_log.items():
            if isinstance(value, str):
                matches = sum(
                    1 for pattern in coordination_indicators
                    if re.search(pattern, value.lower())
                )
                total_score += matches / len(coordination_indicators)
        
        return total_score / len(coordination_log) if coordination_log else 0.0
    
    def evaluate_resolution(self, output: Dict[str, Any]) -> float:
        """Evaluate task resolution rate."""
        tasks_completed = output.get("tasks_completed", 0)
        total_tasks = output.get("total_tasks", 1)
        
        return tasks_completed / max(total_tasks, 1)
    
    def evaluate_quality(self, output: Dict[str, Any]) -> float:
        """Evaluate overall quality."""
        quality_score = output.get("quality_score", 0.5)
        return quality_score
    
    def evaluate_efficiency(
        self,
        output: Dict[str, Any]
    ) -> float:
        """Evaluate efficiency (tasks per time unit)."""
        total_time = output.get("total_time_ms", 1)
        tasks_completed = output.get("tasks_completed", 0)
        
        # More tasks in less time = better
        if total_time <= 0:
            return 1.0
        
        efficiency = (tasks_completed / total_time) * 1000  # normalize
        return min(efficiency, 1.0)
    
    def evaluate(
        self,
        input_data: Dict[str, Any],
        output_data: Dict[str, Any],
        ground_truth: Optional[Dict[str, Any]] = None
    ) -> EvaluationResult:
        """Evaluate Supervisor agent output."""
        coordination_log = output_data.get("coordination_log", {})
        
        if not coordination_log:
            return EvaluationResult(
                agent_name=self.agent_name,
                score=0.0,
                passed=False,
                issues=["No coordination log found"]
            )
        
        coordination = self.evaluate_coordination(coordination_log)
        resolution = self.evaluate_resolution(output_data)
        quality = self.evaluate_quality(output_data)
        efficiency = self.evaluate_efficiency(output_data)
        
        overall = (
            coordination * 0.40 +
            resolution * 0.25 +
            quality * 0.25 +
            efficiency * 0.10
        )
        
        issues = []
        if coordination < 0.5:
            issues.append("Coordination weak")
        if resolution < 0.5:
            issues.append("Low task resolution")
        if quality < 0.5:
            issues.append("Quality issues")
        if efficiency < 0.3:
            issues.append("Inefficient processing")
        
        return EvaluationResult(
            agent_name=self.agent_name,
            score=round(overall, 4),
            passed=self.is_pass(overall),
            metrics={
                "coordination": round(coordination, 4),
                "resolution": round(resolution, 4),
                "quality": round(quality, 4),
                "efficiency": round(efficiency, 4),
            },
            issues=issues,
            details={
                "tasks_completed": output_data.get("tasks_completed", 0),
                "total_tasks": output_data.get("total_tasks", 1),
            }
        )