"""
evaluation/agents/base.py

Base classes for agent evaluation.
"""

from __future__ import annotations

from typing import Dict, Any, List, Optional
from dataclasses import dataclass, field
from abc import ABC, abstractmethod


@dataclass
class EvaluationResult:
    """Evaluation result for an agent."""
    agent_name: str
    score: float = 0.0
    passed: bool = False
    metrics: Dict[str, Any] = field(default_factory=dict)
    issues: List[str] = field(default_factory=list)
    details: Dict[str, Any] = field(default_factory=dict)
    
    @property
    def summary(self) -> str:
        """Get evaluation summary."""
        status = "PASS" if self.passed else "FAIL"
        return f"{self.agent_name}: {status} (score: {self.score:.2f})"
    
    def to_dict(self) -> dict:
        """Convert to dictionary."""
        return {
            "agent_name": self.agent_name,
            "score": self.score,
            "passed": self.passed,
            "metrics": self.metrics,
            "issues": self.issues,
            "details": self.details,
        }


class AgentEvaluator(ABC):
    """Base class for agent evaluators."""
    
    def __init__(self, agent_name: str):
        self.agent_name = agent_name
    
    @abstractmethod
    def evaluate(
        self,
        input_data: Dict[str, Any],
        output_data: Dict[str, Any],
        ground_truth: Optional[Dict[str, Any]] = None
    ) -> EvaluationResult:
        """
        Evaluate agent output.
        
        Args:
            input_data: Agent input
            output_data: Agent output
            ground_truth: Expected output (optional)
        
        Returns:
            EvaluationResult with score and metrics
        """
        pass
    
    def score_to_pass(self) -> float:
        """Minimum score to pass (default: 0.7)."""
        return 0.7
    
    def is_pass(self, score: float) -> bool:
        """Check if score passes."""
        return score >= self.score_to_pass()


# Predefined evaluation templates
EVALUATION_CRITERIA = {
    "summarizer": {
        "coherence": 0.3,
        "completeness": 0.3,
        "accuracy": 0.2,
        "brevity": 0.2,
    },
    "action_item": {
        "clarity": 0.4,
        "actionability": 0.3,
        "completeness": 0.2,
        "owner_assignment": 0.1,
    },
    "decision": {
        "clarity": 0.4,
        "support": 0.3,
        "completeness": 0.3,
    },
    "risk": {
        "severity_identification": 0.4,
        "mitigation_suggestions": 0.3,
        "likelihood": 0.3,
    },
    "qa": {
        "accuracy": 0.5,
        "completeness": 0.3,
        "citation": 0.2,
    },
    "follow_up": {
        "promptness": 0.4,
        "relevance": 0.3,
        "completeness": 0.3,
    },
    "supervisor": {
        "coordination": 0.4,
        "resolution": 0.3,
        "quality": 0.3,
    },
}