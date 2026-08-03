"""
tests/test_agents.py

Test agent evaluators.
"""

from __future__ import annotations

import pytest

from ..agents import (
    SummarizerEvaluator,
    ActionItemEvaluator,
    DecisionEvaluator,
    RiskEvaluator,
    QAEvaluator,
    FollowUpEvaluator,
    SupervisorEvaluator,
)


class TestSummarizerEvaluator:
    """Test Summarizer evaluator."""
    
    def test_evaluate_summary(self):
        """Test summary evaluation."""
        evaluator = SummarizerEvaluator()
        
        input_data = {
            "transcript": "The meeting discussed project timelines. Key decisions were made."
        }
        output_data = {
            "summary": "The meeting covered project timelines and made key decisions."
        }
        
        result = evaluator.evaluate(input_data, output_data)
        
        assert result.agent_name == "Summarizer"
        assert result.score >= 0.0
        assert result.score <= 1.0
    
    def test_evaluate_empty_summary(self):
        """Test empty summary evaluation."""
        evaluator = SummarizerEvaluator()
        
        input_data = {}
        output_data = {"summary": ""}
        
        result = evaluator.evaluate(input_data, output_data)
        
        assert not result.passed
        assert "No summary generated" in result.issues


class TestActionItemEvaluator:
    """Test Action Item evaluator."""
    
    def test_evaluate_action_items(self):
        """Test action item evaluation."""
        evaluator = ActionItemEvaluator()
        
        input_data = {}
        output_data = {
            "action_items": ["Assign report to John by Friday", "Review document"]
        }
        
        result = evaluator.evaluate(input_data, output_data)
        
        assert result.agent_name == "Action Item"
        assert result.score >= 0.0
    
    def test_evaluate_no_action_items(self):
        """Test empty action items evaluation."""
        evaluator = ActionItemEvaluator()
        
        input_data = {}
        output_data = {"action_items": []}
        
        result = evaluator.evaluate(input_data, output_data)
        
        assert not result.passed


class TestDecisionEvaluator:
    """Test Decision evaluator."""
    
    def test_evaluate_decisions(self):
        """Test decision evaluation."""
        evaluator = DecisionEvaluator()
        
        input_data = {}
        output_data = {
            "decisions": ["We decided to launch in Q2", "Approved budget"]
        }
        
        result = evaluator.evaluate(input_data, output_data)
        
        assert result.agent_name == "Decision"
        assert result.score >= 0.0


class TestRiskEvaluator:
    """Test Risk evaluator."""
    
    def test_evaluate_risks(self):
        """Test risk evaluation."""
        evaluator = RiskEvaluator()
        
        input_data = {}
        output_data = {
            "risks": [
                {"risk": "Delayed launch", "description": "Timeline slippage"}
            ]
        }
        
        result = evaluator.evaluate(input_data, output_data)
        
        assert result.agent_name == "Risk"
        assert result.score >= 0.0


class TestQAEvaluator:
    """Test QA evaluator."""
    
    def test_evaluate_qa(self):
        """Test QA evaluation."""
        evaluator = QAEvaluator()
        
        input_data = {}
        output_data = {
            "questions": [{"question": "What is the timeline?", "answer": "Q2 launch"}],
            "answers": [{"answer": "Q2 launch"}]
        }
        
        result = evaluator.evaluate(input_data, output_data)
        
        assert result.agent_name == "QA"
        assert result.score >= 0.0


class TestFollowUpEvaluator:
    """Test Follow-up evaluator."""
    
    def test_evaluate_follow_ups(self):
        """Test follow-up evaluation."""
        evaluator = FollowUpEvaluator()
        
        input_data = {}
        output_data = {
            "follow_ups": ["I will send the report tomorrow", "Review by Friday"]
        }
        
        result = evaluator.evaluate(input_data, output_data)
        
        assert result.agent_name == "Follow-up"
        assert result.score >= 0.0


class TestSupervisorEvaluator:
    """Test Supervisor evaluator."""
    
    def test_evaluate_supervisor(self):
        """Test supervisor evaluation."""
        evaluator = SupervisorEvaluator()
        
        input_data = {}
        output_data = {
            "coordination_log": {
                "task1": "Assigned to Alice",
                "task2": "Scheduled for review"
            },
            "tasks_completed": 2,
            "total_tasks": 2,
            "quality_score": 0.9,
        }
        
        result = evaluator.evaluate(input_data, output_data)
        
        assert result.agent_name == "Supervisor"
        assert result.score >= 0.0


if __name__ == "__main__":
    pytest.main([__file__, "-v"])