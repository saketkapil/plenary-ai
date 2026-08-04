"""
evaluation/metrics/speech.py

Speech Evaluation Metrics for Phase 7.

Metrics:
- Word Error Rate (WER)
- Speaker Attribution Accuracy
"""

from __future__ import annotations

import re
from typing import List, Tuple, Optional
from difflib import SequenceMatcher
from dataclasses import dataclass, field


@dataclass
class SpeechMetrics:
    """Speech evaluation metrics."""
    wer: float = 0.0
    speaker_accuracy: float = 0.0
    word_count: int = 0
    error_count: int = 0
    ref_word_count: int = 0
    
    @staticmethod
    def _normalize(text: str) -> str:
        """Normalize text for comparison."""
        text = text.lower()
        text = re.sub(r'[^\w\s]', '', text)
        text = re.sub(r'\s+', ' ', text).strip()
        return text
    
    @staticmethod
    def _word_error_rate(ref: str, hyp: str) -> Tuple[int, int]:
        """
        Calculate WER using edit distance.
        
        Returns: (edits, ref_words)
        """
        ref = SpeechMetrics._normalize(ref)
        hyp = SpeechMetrics._normalize(hyp)
        
        ref_words = ref.split()
        hyp_words = hyp.split()
        
        if len(ref_words) == 0:
            return (0, 0)
        
        # Build edit distance matrix
        m, n = len(ref_words), len(hyp_words)
        dp = [[0] * (n + 1) for _ in range(m + 1)]
        
        for i in range(m + 1):
            dp[i][0] = i
        for j in range(n + 1):
            dp[0][j] = j
        
        for i in range(1, m + 1):
            for j in range(1, n + 1):
                if ref_words[i-1] == hyp_words[j-1]:
                    dp[i][j] = dp[i-1][j-1]
                else:
                    dp[i][j] = 1 + min(dp[i-1][j],    # deletion
                                       dp[i][j-1],    # insertion
                                       dp[i-1][j-1])  # substitution
        
        return (dp[m][n], len(ref_words))
    
    @classmethod
    def calculate_wer(cls, reference: str, hypothesis: str) -> float:
        """Calculate Word Error Rate between reference and hypothesis."""
        edits, ref_words = cls._word_error_rate(reference, hypothesis)
        if ref_words == 0:
            return 0.0
        return edits / ref_words
    
    @classmethod
    def calculate_speaker_accuracy(
        cls,
        ref_segments: List[Tuple[str, str]],  # (speaker_id, text)
        hyp_segments: List[Tuple[str, str]]
    ) -> float:
        """
        Calculate speaker attribution accuracy.
        
        Compares speaker labels between reference and hypothesis segments.
        """
        if not ref_segments or not hyp_segments:
            return 0.0
        
        # Simple matching: check how many segments have matching speakers
        matches = 0
        total = min(len(ref_segments), len(hyp_segments))
        
        for i in range(total):
            if ref_segments[i][0] == hyp_segments[i][0]:
                matches += 1
        
        return matches / total if total > 0 else 0.0
    
    def to_dict(self) -> dict:
        """Convert metrics to dictionary."""
        return {
            "wer": round(self.wer, 4),
            "speaker_accuracy": round(self.speaker_accuracy, 4),
            "word_count": self.word_count,
            "error_count": self.error_count,
            "ref_word_count": self.ref_word_count,
        }


# Legacy compatibility functions
def calculate_wer(reference: str, hypothesis: str) -> float:
    """Calculate WER (legacy function)."""
    return SpeechMetrics.calculate_wer(reference, hypothesis)


def calculate_speaker_accuracy(
    ref_segments: List[Tuple[str, str]],
    hyp_segments: List[Tuple[str, str]]
) -> float:
    """Calculate speaker accuracy (legacy function)."""
    return SpeechMetrics.calculate_speaker_accuracy(ref_segments, hyp_segments)