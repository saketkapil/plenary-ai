"""
backend/models/platform.py

Phase 5: Platform models for AI optimization, monitoring, and admin dashboard.

Contains:
- ProcessingMetrics: Track processing job metrics
- TokenUsage: Track LLM token usage
- AICost: Track AI API costs
- GuardrailEvent: Log guardrail violations
- ModelRoutingLog: Log model selection routing
- AIConfig: AI service configuration
"""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Optional, Any, Dict

from sqlalchemy import Column, Integer, String, Float, DateTime, Text, JSON, Boolean
from sqlalchemy.sql import func

from backend.database.database import Base


class ModelType(Enum):
    """Supported LLM model types."""
    GROQ = "groq"
    OPENAI = "openai"
    ANTHROPIC = "anthropic"
    LOCAL = "local"


class ProcessingStatus(Enum):
    """Processing job status."""
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    RETRYING = "retrying"


class ProcessingMetrics(Base):
    """Track overall processing metrics."""
    __tablename__ = "processing_metrics"

    id = Column(Integer, primary_key=True)
    total_meetings_processed = Column(Integer, default=0)
    total_chunks_processed = Column(Integer, default=0)
    total_embedding_calls = Column(Integer, default=0)
    last_updated = Column(DateTime, default=func.now(), onupdate=func.now())


class TokenUsage(Base):
    """Track LLM token usage per meeting."""
    __tablename__ = "token_usage"

    id = Column(Integer, primary_key=True)
    meeting_id = Column(Integer, nullable=False)
    model_name = Column(String(100), nullable=False)
    prompt_tokens = Column(Integer, default=0)
    completion_tokens = Column(Integer, default=0)
    total_tokens = Column(Integer, default=0)
    created_at = Column(DateTime, default=func.now())


class AICost(Base):
    """Track AI API costs per meeting."""
    __tablename__ = "ai_costs"

    id = Column(Integer, primary_key=True)
    meeting_id = Column(Integer, nullable=False)
    model_name = Column(String(100), nullable=False)
    prompt_cost = Column(Float, default=0.0)
    completion_cost = Column(Float, default=0.0)
    total_cost = Column(Float, default=0.0)
    created_at = Column(DateTime, default=func.now())


class GuardrailEvent(Base):
    """Log guardrail violations."""
    __tablename__ = "guardrail_events"

    id = Column(Integer, primary_key=True)
    meeting_id = Column(Integer, nullable=False)
    rule_name = Column(String(100), nullable=False)
    violation_type = Column(String(100), nullable=False)
    details = Column(Text, nullable=True)
    resolved = Column(Boolean, default=False)
    created_at = Column(DateTime, default=func.now())


class ModelRoutingLog(Base):
    """Log model selection routing."""
    __tablename__ = "model_routing_logs"

    id = Column(Integer, primary_key=True)
    meeting_id = Column(Integer, nullable=False)
    agent_name = Column(String(100), nullable=False)
    selected_model = Column(String(100), nullable=False)
    reason = Column(Text, nullable=True)
    created_at = Column(DateTime, default=func.now())


class AIConfig(Base):
    """AI service configuration."""
    __tablename__ = "ai_config"

    id = Column(Integer, primary_key=True)
    key = Column(String(100), unique=True, nullable=False)
    value = Column(JSON, nullable=False)
    description = Column(Text, nullable=True)
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())
