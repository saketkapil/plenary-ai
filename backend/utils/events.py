"""
backend/utils/events.py

Centralised Redis pub/sub event publisher for real-time processing updates.

Used by:
  - backend/tasks.py (Celery task)
  - backend/services/ai/pipeline.py (pipeline stages)
  - backend/routes/meeting.py (upload trigger)

Event vocabulary (Phase 5 Module 1 — richer event set):
    UPLOAD_STARTED, UPLOAD_FINISHED
    QUEUED, PROCESSING, TRANSCRIBING, DIARIZING, OCR, CHUNKING, EMBEDDING, LLM
    COMPLETED, FAILED, RETRYING

The WebSocket endpoint (routes/websocket.py) subscribes to:
    meeting_progress:{meeting_id}

Message format (JSON):
    {
        "event":      "TRANSCRIBING",
        "progress":   45,
        "meeting_id": 42,
        "error":      null,
        "timestamp":  "2026-08-02T10:00:00Z"
    }
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import Optional

logger = logging.getLogger("system")


def publish_processing_event(
    meeting_id: int,
    event: str,
    progress: int,
    error: Optional[str] = None,
) -> None:
    """
    Publish a progress event to Redis pub/sub.

    Never raises — a pub/sub failure must never block the pipeline.
    """
    try:
        from backend.config import settings
        import redis  # type: ignore

        channel = f"meeting_progress:{meeting_id}"
        payload = json.dumps(
            {
                "event": event,
                "progress": progress,
                "meeting_id": meeting_id,
                "error": error,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
        )
        redis_kwargs = settings.get_redis_connection_kwargs()
        client = redis.from_url(settings.REDIS_URL, **redis_kwargs)
        client.publish(channel, payload)
        logger.debug("Published %s (progress=%d%%) for meeting %d", event, progress, meeting_id)
    except Exception as exc:  # noqa: BLE001
        logger.debug(
            "Redis publish skipped for meeting %d event %s: %s", meeting_id, event, exc
        )
