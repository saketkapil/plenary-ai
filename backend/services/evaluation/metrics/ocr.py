"""
evaluation/metrics/ocr.py

OCR Evaluation Metrics for Phase 7.

Metrics:
- OCR Precision
- OCR Recall
- OCR Accuracy
"""

from __future__ import annotations

import re
from typing import List, Tuple, Optional
from dataclasses import dataclass


@dataclass
class OCRMetrics:
    """OCR evaluation metrics."""
    precision: float = 0.0
    recall: float = 0.0
    f1_score: float = 0.0
    accuracy: float = 0.0
    total_chars: int = 0
    correct_chars: int = 0
    errors: int = 0
    
    @staticmethod
    def _normalize(text: str) -> str:
        """Normalize text for comparison."""
        text = text.lower()
        text = re.sub(r'[^\w]', '', text)
        return text
    
    @classmethod
    def calculate_char_accuracy(cls, reference: str, hypothesis: str) -> float:
        """Calculate character-level accuracy."""
        ref = cls._normalize(reference)
        hyp = cls._normalize(hypothesis)
        
        if len(ref) == 0:
            return 1.0 if len(hyp) == 0 else 0.0
        
        matches = sum(1 for r, h in zip(ref, hyp) if r == h)
        return matches / len(ref)
    
    @classmethod
    def calculate_word_level_metrics(
        cls,
        ref_words: List[str],
        hyp_words: List[str]
    ) -> Tuple[float, float, float]:
        """
        Calculate word-level precision, recall, F1.
        
        Returns: (precision, recall, f1)
        """
        if not ref_words or not hyp_words:
            return (0.0, 0.0, 0.0)
        
        ref_set = set(ref_words)
        hyp_set = set(hyp_words)
        
        true_positives = len(ref_set & hyp_set)
        
        precision = true_positives / len(hyp_set) if hyp_set else 0.0
        recall = true_positives / len(ref_set) if ref_set else 0.0
        f1 = 2 * precision * recall / (precision + recall) if (precision + recall) > 0 else 0.0
        
        return (precision, recall, f1)
    
    @classmethod
    def calculate_ocr_metrics(
        cls,
        reference: str,
        hypothesis: str
    ) -> 'OCRMetrics':
        """Calculate comprehensive OCR metrics."""
        ref = cls._normalize(reference)
        hyp = cls._normalize(hypothesis)
        
        # Character accuracy
        char_accuracy = cls.calculate_char_accuracy(reference, hypothesis)
        
        # Word-level metrics
        ref_words = ref.split()
        hyp_words = hyp.split()
        precision, recall, f1 = cls.calculate_word_level_metrics(ref_words, hyp_words)
        
        # Calculate error count
        errors = 0
        for i, (r, h) in enumerate(zip(ref, hyp)):
            if r != h:
                errors += 1
        
        return OCRMetrics(
            precision=round(precision, 4),
            recall=round(recall, 4),
            f1_score=round(f1, 4),
            accuracy=round(char_accuracy, 4),
            total_chars=len(ref),
            correct_chars=len(ref) - errors,
            errors=errors,
        )
    
    def to_dict(self) -> dict:
        """Convert metrics to dictionary."""
        return {
            "precision": self.precision,
            "recall": self.recall,
            "f1_score": self.f1_score,
            "accuracy": self.accuracy,
            "total_chars": self.total_chars,
            "correct_chars": self.correct_chars,
            "errors": self.errors,
        }


def calculate_ocr_metrics(reference: str, hypothesis: str) -> OCRMetrics:
    """Calculate OCR metrics (legacy function)."""
    return OCRMetrics.calculate_ocr_metrics(reference, hypothesis)