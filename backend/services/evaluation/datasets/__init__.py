"""
evaluation/datasets/__init__.py

Golden Benchmark Datasets for Phase 7.

Contains synthetic and real-world benchmark meetings for comprehensive evaluation.
"""

from __future__ import annotations

from .golden_meetings import (
    create_short_meeting,
    create_long_meeting,
    create_noisy_meeting,
    create_technical_meeting,
    create_business_meeting,
    create_multi_speaker_meeting,
    create_ocr_heavy_meeting,
    create_mixed_language_meeting,
    BenchmarkMeeting,
    Speaker,
    TranscriptSegment,
    get_all_benchmarks,
)

__all__ = [
    "BenchmarkMeeting",
    "Speaker",
    "TranscriptSegment",
    "create_short_meeting",
    "create_long_meeting",
    "create_noisy_meeting",
    "create_technical_meeting",
    "create_business_meeting",
    "create_multi_speaker_meeting",
    "create_ocr_heavy_meeting",
    "create_mixed_language_meeting",
    "get_all_benchmarks",
]