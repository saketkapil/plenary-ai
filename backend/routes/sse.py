"""
backend/routes/sse.py

Server-Sent Events (SSE) endpoint for processing progress.

GET /meetings/{id}/process/stream
  - Auth: requires JWT (get_current_user)
  - Ownership: verifies meeting belongs to current user
  - Emits: same event stream as WebSocket (meeting_progress:{id} Redis channel)
  - Format: SSE (text/event-stream)

Example response:
    event: PROCESSING
    data: {"event":"PROCESSING","progress":35,"meeting_id":42,"error":null,"timestamp":"..."}

    event: TRANSCRIBING
    data: {"event":"TRANSCRIBING","progress":45,"meeting_id":42,"error":null,"timestamp":"..."}

    event: COMPLETED
    data: {"event":"COMPLETED","progress":100,"meeting_id":42,"error":null,"timestamp":"..."}

Reuses the proven chat-streaming SSE pattern from routes/chat.py (Phase 3).
"""

from __future__ import annotations

import asyncio
import json
import logging
from datetime import datetime, timezone
from typing import AsyncIterator

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.auth.dependencies import get_current_user
from backend.config import settings
from backend.database.database import get_db, db_execute
from backend.models.meeting import Meeting, MeetingStatus
from backend.models.user import User

router = APIRouter(prefix="/meetings", tags=["SSE"])
logger = logging.getLogger(__name__)

_TERMINAL_STATUSES = {
    MeetingStatus.SUMMARY_READY.value,
    MeetingStatus.EMBEDDING_COMPLETE.value,
    MeetingStatus.COMPLETED.value,
    MeetingStatus.FAILED.value,
}


async def _stream_processing_events(
    meeting_id: int,
    user: User,
) -> AsyncIterator[str]:
    """
    Async generator yielding SSE-formatted events from Redis pub/sub.

    Yields SSE lines:
        event: {event_name}\ndata: {json}\n\n

    Closes after a terminal event or 5 min idle timeout.
    """
    # Verify ownership
    from backend.database.database import SessionLocal
    db = SessionLocal()
    try:
        meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
        if not meeting:
            yield f"event: ERROR\ndata: {json.dumps({'error': 'Meeting not found'})}\n\n"
            return
        is_admin = getattr(user, "role", "user") == "admin" or getattr(user, "is_admin", False)
        if meeting.uploaded_by != user.id and not is_admin:
            yield f"event: ERROR\ndata: {json.dumps({'error': 'Not authorized'})}\n\n"
            return
    finally:
        db.close()

    # Subscribe to Redis pub/sub
    try:
        import redis.asyncio as aioredis  # type: ignore

        redis_kwargs = settings.get_redis_connection_kwargs()
        redis_client = aioredis.from_url(settings.REDIS_URL, **redis_kwargs)
        pubsub = redis_client.pubsub()
        channel = f"meeting_progress:{meeting_id}"
        await pubsub.subscribe(channel)

        idle_timeout = 300.0  # 5 minutes
        last_message_time = asyncio.get_event_loop().time()

        try:
            while True:
                now = asyncio.get_event_loop().time()
                if now - last_message_time >= idle_timeout:
                    yield f"event: TIMEOUT\ndata: {json.dumps({'error': 'No updates for 5 minutes'})}\n\n"
                    break

                try:
                    message = await asyncio.wait_for(
                        pubsub.get_message(ignore_subscribe_messages=True),
                        timeout=1.0,
                    )
                except asyncio.TimeoutError:
                    continue

                if message is None:
                    await asyncio.sleep(0.05)
                    continue

                last_message_time = asyncio.get_event_loop().time()

                data = message.get("data", "")
                if not isinstance(data, str):
                    continue

                # Parse event from JSON
                try:
                    payload = json.loads(data)
                    event_name = payload.get("event", "UPDATE")
                    yield f"event: {event_name}\ndata: {data}\n\n"

                    # Close on terminal event
                    if event_name in _TERMINAL_STATUSES or event_name in {"COMPLETED", "FAILED"}:
                        break
                except json.JSONDecodeError:
                    continue

        finally:
            await pubsub.unsubscribe(channel)
            if hasattr(pubsub, "aclose"):
                await pubsub.aclose()
            else:
                await pubsub.close()
            await redis_client.aclose()

    except ImportError:
        # redis.asyncio not available — emit single snapshot
        db = SessionLocal()
        try:
            meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
            if meeting:
                snapshot = {
                    "event": meeting.status,
                    "progress": meeting.progress,
                    "meeting_id": meeting_id,
                    "error": meeting.error_message,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
                yield f"event: {meeting.status}\ndata: {json.dumps(snapshot)}\n\n"
        finally:
            db.close()

    except Exception as exc:
        logger.warning("SSE stream error for meeting %d: %s", meeting_id, exc)
        yield f"event: ERROR\ndata: {json.dumps({'error': str(exc)})}\n\n"


@router.get(
    "/{meeting_id}/process/stream",
    summary="Stream processing progress via SSE",
    description=(
        "Server-Sent Events endpoint for real-time processing updates. "
        "Same event stream as WebSocket (meeting_progress:{id} Redis channel). "
        "Use this for clients that prefer SSE over WebSocket."
    ),
)
async def stream_processing_progress(
    meeting_id: int,
    current_user: User = Depends(get_current_user),
) -> StreamingResponse:
    """
    SSE endpoint for processing progress.

    Returns a persistent HTTP connection that streams events as they happen.
    Clients should listen for 'event:' and 'data:' lines.
    """
    return StreamingResponse(
        _stream_processing_events(meeting_id, current_user),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",  # Disable nginx buffering
        },
    )
