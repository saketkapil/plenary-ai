"""
backend/routes/websocket.py

WebSocket endpoint for real-time meeting processing progress updates.

Endpoint
--------
    WS /ws/meetings/{meeting_id}?token=<jwt>

Authentication
--------------
WebSocket handshakes cannot carry Authorization headers the same way REST
calls do, so the JWT is passed as a query parameter:
    ws://localhost:8000/ws/meetings/42?token=eyJ...

The token is validated with the same decode_access_token() used by the
HTTP auth dependency.  Connections are rejected (close 4001) if the token
is missing, invalid, or does not belong to the meeting owner.

Message format (server → client, JSON)
--------------------------------------
    {
        "event":      "PROCESSING",          // MeetingStatus value or lifecycle label
        "progress":   35,                    // 0-100
        "meeting_id": 42,
        "error":      null,                  // set only on FAILED / RETRYING
        "timestamp":  "2026-07-28T10:00:00Z"
    }

Redis pub/sub
-------------
The Celery task (backend/tasks.py) publishes events to:
    meeting_progress:{meeting_id}

This endpoint subscribes to that channel, forwards every message to the
WebSocket client, and cleans up the Redis subscription on disconnect so
there are no leaked resources.

Fallback
--------
If Redis is unavailable the endpoint falls back to sending a single
snapshot of the current meeting status from the DB, then closes cleanly.
HTTP polling endpoints (GET /meetings/{id}/status) continue to work
regardless — they do not depend on this endpoint.

Reconnect behaviour
-------------------
Clients are encouraged to reconnect on close code 1001 (going away) or
1011 (server error).  The endpoint sends a terminal message before closing
on FAILED or SUMMARY_READY so clients know they don't need to reconnect.
"""

from __future__ import annotations

import asyncio
import json
import logging
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect, status
from sqlalchemy.orm import Session

from backend.auth.jwt_handler import decode_access_token
from backend.config import settings
from backend.database.database import SessionLocal
from backend.models.meeting import Meeting, MeetingStatus
from backend.models.user import User

router = APIRouter(tags=["WebSocket"])
logger = logging.getLogger(__name__)

# Status values that mean processing is done — no more events will come.
_TERMINAL_STATUSES = {
    MeetingStatus.SUMMARY_READY.value,
    MeetingStatus.EMBEDDING_COMPLETE.value,
    MeetingStatus.COMPLETED.value,
    MeetingStatus.FAILED.value,
}


# ---------------------------------------------------------------------------
# Auth helper (query-param JWT, no HTTPBearer dependency)
# ---------------------------------------------------------------------------

def _authenticate_ws(token: Optional[str], meeting_id: int) -> Optional[User]:
    """
    Validate the JWT and verify the user owns the meeting.

    Returns the User object on success, None on any failure.
    """
    if not token:
        return None

    payload = decode_access_token(token)
    if not payload:
        return None

    user_id_str = payload.get("sub")
    if not user_id_str:
        return None

    db: Session = SessionLocal()
    try:
        user = db.query(User).filter(User.id == int(user_id_str)).first()
        if not user:
            return None

        meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
        is_admin = getattr(user, "role", "user") == "admin" or getattr(user, "is_admin", False)
        if not meeting or (meeting.uploaded_by != user.id and not is_admin):
            return None

        return user
    except Exception as exc:
        logger.error("Error in WS auth: %s", exc)
        return None
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Snapshot helper — read current status from DB
# ---------------------------------------------------------------------------

def _get_meeting_snapshot(meeting_id: int) -> Optional[dict]:
    """Return a status snapshot dict for the given meeting, or None if not found."""
    db: Session = SessionLocal()
    try:
        meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
        if not meeting:
            return None
        return {
            "event": meeting.status,
            "progress": meeting.progress,
            "meeting_id": meeting_id,
            "error": meeting.error_message,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
    finally:
        db.close()


# ---------------------------------------------------------------------------
# WebSocket endpoint
# ---------------------------------------------------------------------------

@router.websocket("/ws/meetings/{meeting_id}")
async def meeting_progress_ws(
    websocket: WebSocket,
    meeting_id: int,
    token: Optional[str] = Query(
        default=None,
        description="JWT access token (required — Authorization header not supported on WS)",
    ),
) -> None:
    """
    Stream real-time processing progress events for a meeting.

    Connect with:
        ws://<host>/ws/meetings/{id}?token=<jwt>

    The connection is closed with code 4001 if authentication fails.
    Once the meeting reaches a terminal state (SUMMARY_READY, FAILED, etc.)
    the server sends a final message and closes cleanly with code 1000.

    The client should reconnect on codes 1001 or 1011.
    """
    # ── 1. Authenticate before accepting the connection ───────────────────
    user = _authenticate_ws(token, meeting_id)
    if user is None:
        await websocket.close(code=4001, reason="Unauthorized: invalid token or meeting ownership")
        return

    await websocket.accept()
    logger.info(
        "WS connected — user=%d meeting_id=%d", user.id, meeting_id
    )

    # ── 2. Send immediate snapshot so the client has current state ────────
    try:
        snapshot = _get_meeting_snapshot(meeting_id)
        if snapshot is None:
            await websocket.send_text(json.dumps({
                "event": "ERROR",
                "progress": 0,
                "meeting_id": meeting_id,
                "error": "Meeting not found",
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }))
            await websocket.close(code=1011, reason="Meeting not found")
            return

        await websocket.send_text(json.dumps(snapshot))

        # If already in a terminal state, nothing more to stream.
        if snapshot["event"] in _TERMINAL_STATUSES:
            await websocket.close(code=1000, reason="Processing already complete")
            return

        # ── 3. Subscribe to Redis pub/sub and forward events ─────────────────
        channel = f"meeting_progress:{meeting_id}"

        try:
            import redis.asyncio as aioredis  # type: ignore

            redis_kwargs = settings.get_redis_connection_kwargs()
            redis_client = aioredis.from_url(settings.REDIS_URL, **redis_kwargs)
            pubsub = redis_client.pubsub()
            await pubsub.subscribe(channel)

            try:
                await _stream_redis_events(
                    websocket=websocket,
                    pubsub=pubsub,
                    meeting_id=meeting_id,
                    channel=channel,
                )
            finally:
                # Always clean up the subscription — no memory leaks on disconnect.
                try:
                    await pubsub.unsubscribe(channel)
                    if hasattr(pubsub, "aclose"):
                        await pubsub.aclose()
                    else:
                        await pubsub.close()
                    await redis_client.aclose()
                except Exception:  # noqa: BLE001
                    pass

        except ImportError:
            # redis.asyncio not available — fall back to polling DB.
            logger.warning(
                "redis.asyncio not available; falling back to DB polling for meeting %d",
                meeting_id,
            )
            await _stream_db_polling(websocket=websocket, meeting_id=meeting_id)

        except Exception as exc:  # noqa: BLE001
            # Redis is unavailable — fall back to DB polling.
            logger.warning(
                "Redis unavailable (%s); falling back to DB polling for meeting %d",
                exc, meeting_id,
            )
            await _stream_db_polling(websocket=websocket, meeting_id=meeting_id)

    except (WebSocketDisconnect, RuntimeError):
        logger.info("WS client disconnected — meeting_id=%d", meeting_id)
        return

    logger.info("WS closed — user=%d meeting_id=%d", user.id, meeting_id)


# ---------------------------------------------------------------------------
# Redis streaming loop
# ---------------------------------------------------------------------------

async def _stream_redis_events(
    websocket: WebSocket,
    pubsub,  # aioredis PubSub
    meeting_id: int,
    channel: str,
) -> None:
    """
    Listen for pub/sub messages and forward them to the WebSocket client.

    Exits when:
    - The client disconnects (WebSocketDisconnect).
    - A terminal status event is received (FAILED, SUMMARY_READY, etc.).
    - No message is received for 5 minutes (idle timeout → send a heartbeat).
    """
    idle_timeout_seconds = 300  # 5 minutes
    heartbeat_interval = 30     # send a keepalive ping every 30 s of silence

    last_message_time = asyncio.get_event_loop().time()

    try:
        while True:
            now = asyncio.get_event_loop().time()
            elapsed = now - last_message_time

            if elapsed >= idle_timeout_seconds:
                # Nothing heard for 5 min — close gracefully.
                await websocket.send_text(json.dumps({
                    "event": "TIMEOUT",
                    "progress": 0,
                    "meeting_id": meeting_id,
                    "error": "No updates received for 5 minutes. Reconnect if needed.",
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }))
                await websocket.close(code=1001, reason="Idle timeout")
                return

            if elapsed >= heartbeat_interval:
                # Send a heartbeat ping so proxies don't kill the connection.
                try:
                    await websocket.send_text(json.dumps({
                        "event": "HEARTBEAT",
                        "progress": -1,
                        "meeting_id": meeting_id,
                        "error": None,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    }))
                except WebSocketDisconnect:
                    return

            # Non-blocking get with a short timeout so we can check heartbeat.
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

            # Forward the raw JSON payload to the WS client.
            data = message.get("data", "")
            if not isinstance(data, str):
                continue

            try:
                await websocket.send_text(data)
            except WebSocketDisconnect:
                return

            # Check if this was a terminal event — if so, close cleanly.
            try:
                payload = json.loads(data)
                if payload.get("event") in _TERMINAL_STATUSES:
                    await websocket.close(code=1000, reason="Processing complete")
                    return
            except (json.JSONDecodeError, AttributeError):
                pass

    except WebSocketDisconnect:
        logger.debug("WS client disconnected from meeting %d channel", meeting_id)


# ---------------------------------------------------------------------------
# DB polling fallback (no Redis)
# ---------------------------------------------------------------------------

async def _stream_db_polling(
    websocket: WebSocket,
    meeting_id: int,
    poll_interval: float = 2.0,
) -> None:
    """
    Fallback when Redis is unavailable: poll the DB every `poll_interval`
    seconds and forward status changes to the client.

    Closes cleanly once a terminal status is reached or the client disconnects.
    """
    last_status = None
    last_progress = None

    try:
        while True:
            snapshot = _get_meeting_snapshot(meeting_id)
            if snapshot is None:
                await websocket.close(code=1011, reason="Meeting not found")
                return

            current_status = snapshot["event"]
            current_progress = snapshot["progress"]

            # Only send if something changed (avoid flooding the client).
            if current_status != last_status or current_progress != last_progress:
                try:
                    await websocket.send_text(json.dumps(snapshot))
                except WebSocketDisconnect:
                    return
                last_status = current_status
                last_progress = current_progress

            if current_status in _TERMINAL_STATUSES:
                await websocket.close(code=1000, reason="Processing complete")
                return

            await asyncio.sleep(poll_interval)

    except WebSocketDisconnect:
        logger.debug("WS client disconnected from DB-polling loop for meeting %d", meeting_id)
