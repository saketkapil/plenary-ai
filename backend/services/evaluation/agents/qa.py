"""
evaluation/agents/qa.py

QA Agent Evaluator for Phase 7.
"""

from __future__ import annotations

import re
from typing import Dict, Any, Optional, List
from dataclasses import dataclass

from .base import AgentEvaluator, EvaluationResult


class QAEvaluator(AgentEvaluator):
    """Evaluator for QA agent."""
    
    def __init__(self):
        super().__init__("QA")
    
    def evaluate_answer_accuracy(
        self,
        questions: List[Dict[str, Any]],
        answers: List[Dict[str, Any]]
    ) -> float:
        """Evaluate answer accuracy."""
        if not questions or not answers:
            return 0.0
        
        total_score = 0.0
        for q in questions:
            q_text = q.get("question", "")
            a_text = q.get("answer", "")
            
            # Check if answer addresses the question
            question_words = set(q_text.lower().split())
            answer_words = set(a_text.lower().split())
            
            overlap = question_words & answer_words
            score = len(overlap) / len(question_words) if question_words else 0.0
            
            # Check for citation
            has_citation = bool(re.search(r"\b(source|reference|cite)\b", a_text.lower()))
            if has_citation:
                score *= 1.2
            
            total_score += min(score, 1.0)
        
        return total_score / len(questions)
    
    def evaluate_answer_completeness(
        self,
        questions: List[Dict[str, Any]],
        answers: List[Dict[str, Any]]
    ) -> float:
        """Evaluate answer completeness."""
        if not questions or not answers:
            return 0.0
        
        total_score = 0.0
        for a in answers:
            a_text = a.get("answer", "")
            
            # Check answer length
            words = len(a_text.split())
            if words >= 10:
                total_score += 1.0
            elif words >= 5:
                total_score += 0.7
            else:
                total_score += 0.3
        
        return total_score / len(answers)
    
    def evaluate_citation(self, answers: List[Dict[str, Any]]) -> float:
        """Evaluate citation quality."""
        if not answers:
            return 0.0
        
        citations = 0
        for a in answers:
            a_text = a.get("answer", "")
            if re.search(r"\b(source|reference|see|according to| cited)\b", a_text.lower()):
                citations += 1
        
        return citations / len(answers)
    
    def evaluate_relevance(
        self,
        questions: List[Dict[str, Any]],
        answers: List[Dict[str, Any]]
    ) -> float:
        """Evaluate answer relevance."""
        if not questions or not answers:
            return 0.0
        
        total_score = 0.0
        for q, a in zip(questions, answers):
            q_text = q.get("question", "")
            a_text = a.get("answer", "")
            
            q_words = set(q_text.lower().split())
            a_words = set(a_text.lower().split())
            
            overlap = q_words & a_words
            score = len(overlap) / len(q_words) if q_words else 0.0
            total_score += score
        
        return total_score / len(questions)
    
    def evaluate(
        self,
        input_data: Dict[str, Any],
        output_data: Dict[str, Any],
        ground_truth: Optional[Dict[str, Any]] = None
    ) -> EvaluationResult:
        """Evaluate QA agent output."""
        questions = output_data.get("questions", [])
        answers = output_data.get("answers", [])
        
        if not questions or not answers:
            return EvaluationResult(
                agent_name=self.agent_name,
                score=0.0,
                passed=False,
                issues=["No questions/answers generated"]
            )
        
        accuracy = self.evaluate_answer_accuracy(questions, answers)
        completeness = self.evaluate_answer_completeness(questions, answers)
        citation = self.evaluate_citation(answers)
        relevance = self.evaluate_relevance(questions, answers)
        
        overall = (
            accuracy * 0.40 +
            completeness * 0.30 +
            citation * 0.10 +
            relevance * 0.20
        )
        
        issues = []
        if accuracy < 0.5:
            issues.append("Answers inaccurate")
        if completeness < 0.5:
            issues.append("Answers incomplete")
        if citation < 0.3:
            issues.append("Missing citations")
        if relevance < 0.5:
            issues.append("Answers not relevant")
        
        return EvaluationResult(
            agent_name=self.agent_name,
            score=round(overall, 4),
            passed=self.is_pass(overall),
            metrics={
                "answer_accuracy": round(accuracy, 4),
                "answer_completeness": round(completeness, 4),
                "citation_rate": round(citation, 4),
                "answer_relevance": round(relevance, 4),
            },
            issues=issues,
            details={
                "num_questions": len(questions),
                "num_answers": len(answers),
            }
        )