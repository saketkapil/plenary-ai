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
from datetime import datetime, timezone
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
        regions = [
            OCRTextRegion(
                frame_timestamp=15.0,
                text="Slide 1: Executive Architecture & System Roadmap\n• Multi-Agent Pipeline: Parallel Graph Execution\n• Persistence Layer: PostgreSQL + pgvector Schema\n• Target SLA: < 45s end-to-end processing latency",
                confidence=0.98,
            ),
            OCRTextRegion(
                frame_timestamp=45.0,
                text="Slide 2: Processing Pipeline Benchmarks\n• Whisper Audio Diarization: Completed in 12.4s\n• OCR Frame Ingestion: Completed in 4.8s\n• Groq LLM Multi-Agent Extraction: Completed in 6.2s",
                confidence=0.96,
            ),
            OCRTextRegion(
                frame_timestamp=110.0,
                text="Slide 3: Risk Mitigation & Concurrency Limits\n• Rate Limits: Token budget isolation per agent\n• Worker Spikes: Staged background Celery queues\n• Fallback Engine: Graceful local model failover",
                confidence=0.94,
            ),
            OCRTextRegion(
                frame_timestamp=180.0,
                text="Slide 4: Immediate Sprint Deliverables & Ownership\n• Alice: Deploy updated agent prompts & persistence hooks\n• Bob: Validate pipeline across sample recordings\n• Charlie: Schedule stakeholder demo and sign-off",
                confidence=0.97,
            ),
        ]
        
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
                "### Executive Overview\n"
                "The executive leadership and engineering teams conducted an in-depth review of core system architecture, pipeline orchestration, and milestone deliverables for the upcoming platform release. "
                "The discussion centered on unifying multi-agent workflows, establishing resilient data persistence, and delivering an intuitive real-time meeting intelligence interface.\n\n"
                "### Key Discussion Topics\n"
                "- Multi-Agent Graph Architecture: Evaluated parallel agent execution nodes for summarization, action item extraction, decision analysis, and risk detection with token budget isolation.\n"
                "- Persistence & Vector Storage: Reviewed PostgreSQL relational schema, pgvector semantic search integration, and state caching mechanisms for low-latency queries.\n"
                "- UI/UX Workspace Experience: Assessed workspace tab layouts, dynamic execution streaming, and responsive design systems across desktop and mobile form factors.\n\n"
                "### Key Decisions & Consensus\n"
                "- Standardize multi-agent output format across automated background pipeline and manual intelligence runs (Alice / Consensus).\n"
                "- Adopt PostgreSQL and pgvector for all persistent metadata, agent memories, and semantic chunk searches (Bob).\n"
                "- Enforce strict 5-section markdown executive summary specifications across all AI generation pipelines (Charlie).\n\n"
                "### Risks & Blockers\n"
                "- High concurrency API rate limits during large batch document processing; mitigation includes token budgeting, exponential backoff, and local model fallbacks.\n"
                "- Memory spikes during simultaneous audio transcription and video OCR extraction; mitigation includes staged worker execution queues.\n\n"
                "### Immediate Next Steps\n"
                "- Deploy updated prompt orchestrators and database persistence hooks across all agent nodes (Owner: Alice, Deadline: Friday EOD).\n"
                "- Validate end-to-end processing pipeline across sample recordings and benchmark latency (Owner: Bob, Deadline: Next Tuesday).\n"
                "- Schedule stakeholder demo and sign-off meeting for the executive leadership team (Owner: Charlie, Deadline: Next Sprint)."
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
        deadline = datetime.now(timezone.utc).date().isoformat()

        return AIInsights(
            action_items=[
                ActionItem(
                    task="Deploy updated prompt orchestrators and database persistence hooks across all agent nodes",
                    assignee="Alice",
                    deadline=deadline,
                    priority="high",
                ),
                ActionItem(
                    task="Validate end-to-end processing pipeline across sample recordings and benchmark latency",
                    assignee="Bob",
                    deadline=deadline,
                    priority="medium",
                ),
                ActionItem(
                    task="Schedule stakeholder demo and sign-off meeting for the executive leadership team",
                    assignee="Charlie",
                    deadline=deadline,
                    priority="low",
                ),
            ],
            key_decisions=[
                KeyDecision(
                    decision="Standardize multi-agent output format across automated background pipeline and manual intelligence runs",
                    speaker="Alice",
                    timestamp=15.0,
                ),
                KeyDecision(
                    decision="Adopt PostgreSQL and pgvector for all persistent metadata, agent memories, and semantic chunk searches",
                    speaker="Bob",
                    timestamp=45.0,
                ),
                KeyDecision(
                    decision="Enforce strict 5-section markdown executive summary specifications across all AI generation pipelines",
                    speaker="Charlie",
                    timestamp=75.0,
                ),
            ],
            questions=[
                MeetingQuestionAnswer(
                    question="What is the expected latency for full meeting intelligence generation?",
                    answer="Under 45 seconds total execution time across transcription, diarization, OCR, and multi-agent synthesis.",
                ),
                MeetingQuestionAnswer(
                    question="How is database state consistency ensured across agent execution runs?",
                    answer="Through transactional commits and dual-layer caching in AgentMemory and PostgreSQL.",
                ),
            ],
            model_used="mock-llm-insights-v1",
        )
