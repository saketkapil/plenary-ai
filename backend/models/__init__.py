"""
models/__init__.py

Centralized model registration for Alembic autodiscovery.
Import all models here so alembic autogenerate can detect them.
"""

from backend.models.user import User
from backend.models.meeting import Meeting, MeetingStatus

# Phase 2.2: AI storage models
from backend.models.transcript import Transcript
from backend.models.ocr_result import OCRResult
from backend.models.meeting_chunk import MeetingChunk, EmbeddingStatus
from backend.models.summary import Summary
from backend.models.action_item import ActionItem, ActionItemStatus
from backend.models.key_decision import KeyDecision
from backend.models.meeting_question import MeetingQuestion
from backend.models.processing_log import ProcessingLog, LogLevel

# Phase 4: Agent output cache (for meeting memory tier 2)
from backend.services.agents.memory import AgentOutputCache

# Phase 5: Platform models
# TODO: Create platform.py with these models
# from backend.models.platform import (
#     ProcessingMetrics,
#     TokenUsage,
#     AICost,
#     GuardrailEvent,
#     ModelRoutingLog,
#     AIConfig,
# )

__all__ = [
    "User",
    "Meeting",
    "MeetingStatus",
    "Transcript",
    "OCRResult",
    "MeetingChunk",
    "EmbeddingStatus",
    "Summary",
    "ActionItem",
    "ActionItemStatus",
    "KeyDecision",
    "MeetingQuestion",
    "ProcessingLog",
    "LogLevel",
    "AgentOutputCache",
    # Phase 5 (commented out - models not yet created)
    # "ProcessingMetrics",
    # "TokenUsage",
    # "AICost",
    # "GuardrailEvent",
    # "ModelRoutingLog",
    # "AIConfig",
]
