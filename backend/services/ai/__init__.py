"""
backend/services/ai

AI Meeting Processing Pipeline package.

Public exports:
    run_pipeline_background   — callable for FastAPI BackgroundTasks
    MeetingProcessingPipeline — full pipeline class for direct use
"""

from backend.services.ai.pipeline import (
    MeetingProcessingPipeline,
    run_pipeline_background,
)

__all__ = [
    "MeetingProcessingPipeline",
    "run_pipeline_background",
]
