"""
services/ai/mock.py

Mock AI implementation for development and testing.

This module provides fake implementations of the AIInterface that return
predictable, stubbed data. No real AI models are called.

Purpose:
- Allow orchestration logic to be tested without real AI
- Enable UI development before AI services are available
- Provide fallback behavior for local development

IMPORTANT: This is NOT for production use. Replace with real implementations
that call Whisper, LLM APIs, etc.
"""

import random
import uuid
from datetime import datetime
from typing import List, Optional

from backend.services.ai import (
    AIInterface,
    TranscriptionResult,
    TranscriptionSegment,
    OCRResult,
    OCRTextRegion,
    SummaryResult,
    ActionItem,
    KeyDecision,
    MeetingQuestionAnswer,
    AIInsights,
)


class MockAI(AIInterface):
    """
    Mock AI implementation that returns static/fake data.
    
    Do NOT use in production. This is purely for development and testing
    the processing orchestration layer.
    """

    def transcribe_audio(self, file_path: str, file_type: str) -> TranscriptionResult:
        """
        Mock transcription - returns fake transcript segments.
        
        Args:
            file_path: Path to file (not actually used in mock)
            file_type: MIME type (not actually used in mock)
            
        Returns:
            TranscriptionResult with 5-10 fake segments
        """
        # Fake speaker names
        speakers = ["Alice", "Bob", "Charlie", "Diana", "Eve"]
        
        # Fake transcript content
        segments = []
        current_time = 0.0
        
        for i in range(random.randint(5, 10)):
            duration = random.uniform(2.0, 10.0)
            segments.append(TranscriptionSegment(
                speaker=random.choice(speakers),
                text=f"Speaker says something meaningful about the project timeline and deliverables at {current_time:.2f} seconds.",
                start_time=round(current_time, 2),
                end_time=round(current_time + duration, 2),
            ))
            current_time += duration + random.uniform(0.5, 2.0)
        
        return TranscriptionResult(
            segments=segments,
            language="en",
            model_used="mock-whisper-v1",
        )

    def extract_ocr(self, file_path: str, file_type: str) -> OCRResult:
        """
        Mock OCR - returns fake text regions.
        
        Args:
            file_path: Path to file (not actually used in mock)
            file_type: MIME type (not actually used in mock)
            
        Returns:
            OCRResult with 3-7 fake text regions
        """
        regions = []
        for i in range(random.randint(3, 7)):
            regions.append(OCRTextRegion(
                frame_timestamp=round(random.uniform(0, 300), 2),
                text=f"OCR extracted text block {i+1} containing meeting notes and action items.",
                confidence=round(random.uniform(0.7, 0.99), 3),
            ))
        
        return OCRResult(
            regions=regions,
            model_used="mock-ocr-v1",
        )

    def generate_summary(self, text: str, meeting_type: Optional[str] = None) -> SummaryResult:
        """
        Mock summary generation.
        
        Args:
            text: The text to summarize (not actually used in mock)
            meeting_type: Optional meeting type hint (not actually used)
            
        Returns:
            SummaryResult with a static summary
        """
        return SummaryResult(
            summary=(
                "This meeting covered project planning and timeline discussions. "
                "Key topics included feature development priorities, resource allocation, "
                "and upcoming deliverables. Several action items were assigned to team members."
            ),
            model_used="mock-llm-summary-v1",
            summary_type="detailed",
        )

    def extract_insights(self, text: str) -> AIInsights:
        """
        Mock insights extraction.
        
        Args:
            text: The text to analyze (not actually used in mock)
            
        Returns:
            AIInsights with fake action items, decisions, and questions
        """
        return AIInsights(
            action_items=[
                ActionItem(
                    task="Draft initial project requirements document",
                    assignee="Alice",
                    deadline=(datetime.now().strftime("%Y-%m-%d")),
                    priority="high",
                ),
                ActionItem(
                    task="Schedule follow-up planning session",
                    assignee="Bob",
                    deadline=(datetime.now().strftime("%Y-%m-%d")),
                    priority="medium",
                ),
                ActionItem(
                    task="Review API documentation",
                    assignee="Charlie",
                    deadline=(datetime.now().strftime("%Y-%m-%d")),
                    priority="low",
                ),
            ],
            key_decisions=[
                KeyDecision(
                    decision="Use PostgreSQL as the primary database for the project",
                    speaker="Alice",
                    timestamp=12.5,
                ),
                KeyDecision(
                    decision="Launch MVP by end of quarter",
                    speaker="Bob",
                    timestamp=45.0,
                ),
            ],
            questions=[
                MeetingQuestionAnswer(
                    question="What is the expected timeline for the first prototype?",
                    answer="We expect to have the first prototype ready in approximately 6 weeks.",
                ),
                MeetingQuestionAnswer(
                    question="How will we handle authentication?",
                    answer="We will implement OAuth2 with JWT tokens for authentication.",
                ),
            ],
            model_used="mock-llm-insights-v1",
        )
