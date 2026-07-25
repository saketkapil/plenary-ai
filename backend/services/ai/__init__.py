"""
services/ai/__init__.py

AI service interface layer.

This package defines the contract between the processing service and AI/LLM
services. The processing service depends only on the interfaces, not on
concrete implementations.

Design:
- AIInterface: Abstract base class defining the required methods
- MockAI: Mock implementation for development/testing (no real AI logic)
- Future: Real implementations (Whisper, LLM, etc.) would implement AIInterface
"""

from abc import ABC, abstractmethod
from typing import List, Optional

from pydantic import BaseModel


__all__ = [
    "AIInterface",
    "TranscriptionSegment",
    "TranscriptionResult",
    "OCRTextRegion",
    "OCRResult",
    "SummaryResult",
    "ActionItem",
    "KeyDecision",
    "MeetingQuestionAnswer",
    "AIInsights",
]


# ============================================================================
# Data Models (returned by AI services)
# ============================================================================

class TranscriptionSegment(BaseModel):
    """Single transcript segment/utterance."""
    speaker: Optional[str] = None
    text: str
    start_time: Optional[float] = None  # seconds from start
    end_time: Optional[float] = None    # seconds from start


class TranscriptionResult(BaseModel):
    """Complete transcription result."""
    segments: List[TranscriptionSegment]
    language: Optional[str] = None
    model_used: Optional[str] = None


class OCRTextRegion(BaseModel):
    """Single OCR-extracted text region from a frame."""
    frame_timestamp: Optional[float] = None  # seconds from start
    text: Optional[str] = None
    confidence: Optional[float] = None  # 0.0 - 1.0


class OCRResult(BaseModel):
    """Complete OCR result for a meeting."""
    regions: List[OCRTextRegion]
    model_used: Optional[str] = None


class SummaryResult(BaseModel):
    """AI-generated meeting summary."""
    summary: str
    model_used: Optional[str] = None
    summary_type: Optional[str] = None  # "brief", "detailed", "actionable", etc.


class ActionItem(BaseModel):
    """Extracted action item from the meeting."""
    task: str
    assignee: Optional[str] = None
    deadline: Optional[str] = None  # ISO format date string
    priority: Optional[str] = None  # "high", "medium", "low"


class KeyDecision(BaseModel):
    """Extracted key decision from the meeting."""
    decision: str
    speaker: Optional[str] = None
    timestamp: Optional[float] = None  # seconds from start


class MeetingQuestionAnswer(BaseModel):
    """A Q&A pair generated from the meeting."""
    question: str
    answer: str


class AIInsights(BaseModel):
    """All AI insights extracted from a meeting."""
    action_items: List[ActionItem]
    key_decisions: List[KeyDecision]
    questions: List[MeetingQuestionAnswer]
    model_used: Optional[str] = None


# ============================================================================
# AI Interface (contract)
# ============================================================================

class AIInterface(ABC):
    """
    Abstract interface for all AI/LLM services.
    
    The processing service depends only on this interface, allowing us to:
    - Swap implementations (mock -> real) without changing orchestration logic
    - Test orchestration without real AI calls
    - Add new AI capabilities without modifying processing_service.py
    """

    @abstractmethod
    def transcribe_audio(self, file_path: str, file_type: str) -> TranscriptionResult:
        """
        Transcribe audio/video file to text.
        
        Args:
            file_path: Path to the uploaded file in storage
            file_type: MIME type of the file (audio/mpeg, video/mp4, etc.)
            
        Returns:
            TranscriptionResult with segments, language, and model info
        """
        pass

    @abstractmethod
    def extract_ocr(self, file_path: str, file_type: str) -> OCRResult:
        """
        Extract text from documents or video frames.
        
        Args:
            file_path: Path to the uploaded file in storage
            file_type: MIME type of the file
            
        Returns:
            OCRResult with text regions and confidence scores
        """
        pass

    @abstractmethod
    def generate_summary(self, text: str, meeting_type: Optional[str] = None) -> SummaryResult:
        """
        Generate a summary of the meeting content.
        
        Args:
            text: Transcribed text or document content
            meeting_type: Optional hint about meeting type (e.g., "standup", "planning")
            
        Returns:
            SummaryResult with the generated summary text
        """
        pass

    @abstractmethod
    def extract_insights(self, text: str) -> AIInsights:
        """
        Extract action items, decisions, and Q&A from meeting content.
        
        Args:
            text: Transcribed text or document content
            
        Returns:
            AIInsights containing action items, decisions, and questions
        """
        pass


# Import MockAI at module level to make it accessible for dependency injection
# Note: The actual MockAI implementation is in backend.services.ai.mock module
