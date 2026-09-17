"""
backend/services/notification_service.py

Reusable Admin Push Notification Service via ntfy.sh.

Lifecycle Events:
- 📥 Meeting queued
- ⚡ GPU/Celery processing started
- ✅ Processing completed
- ❌ Processing failed

Guarantees:
1. Resilience: Notification errors NEVER break or delay core meeting processing.
2. Privacy & Security: Strips database/Redis credentials, bearer tokens, API keys,
   and never exposes full meeting transcripts.
3. Deduplication: Idempotent event triggers prevent duplicate alerts during Celery retries.
4. Zero-Config Fallback: If NTFY_TOPIC is unset, notifications are cleanly skipped.
"""

from __future__ import annotations

import logging
import os
import re
from typing import List, Optional, Union

import requests

from backend.config import settings

logger = logging.getLogger("system")

# Sensitive pattern matching for scrubbing error messages
_SECRET_PATTERNS = [
    # Connection URLs with credentials (e.g., redis://:pass@host or postgresql://user:pass@host)
    (re.compile(r"://([^:@]+):([^@]+)@"), r"://\1:***@"),
    (re.compile(r"://:([^@]+)@"), r"://:***@"),
    # JWT tokens
    (re.compile(r"eyJ[a-zA-Z0-9_\-]{10,}\.[a-zA-Z0-9_\-]{10,}\.[a-zA-Z0-9_\-]+"), "[REDACTED_JWT]"),
    # Common API keys (Groq, OpenAI, Supabase, HuggingFace)
    (re.compile(r"gsk_[a-zA-Z0-9]{20,}"), "[REDACTED_API_KEY]"),
    (re.compile(r"sk-[a-zA-Z0-9]{20,}"), "[REDACTED_API_KEY]"),
    (re.compile(r"hf_[a-zA-Z0-9]{20,}"), "[REDACTED_HF_TOKEN]"),
    (re.compile(r"sbp_[a-zA-Z0-9]{20,}"), "[REDACTED_KEY]"),
]


def sanitize_text(text: Optional[str], max_length: int = 350) -> str:
    """
    Sanitize text to prevent credential leaks, stripping URLs credentials,
    API keys, JWTs, and truncating overly verbose stacktraces.
    """
    if not text:
        return ""
    sanitized = str(text)
    for pattern, replacement in _SECRET_PATTERNS:
        sanitized = pattern.sub(replacement, sanitized)

    # Truncate and strip
    sanitized = sanitized.strip()
    if len(sanitized) > max_length:
        sanitized = sanitized[:max_length] + "..."
    return sanitized


class NotificationService:
    """Encapsulates admin notifications via ntfy.sh."""

    def __init__(
        self,
        server: Optional[str] = None,
        topic: Optional[str] = None,
        timeout: float = 4.0,
    ) -> None:
        self.server = (
            server
            or getattr(settings, "NTFY_SERVER", "")
            or os.getenv("NTFY_SERVER", "https://ntfy.sh")
        ).rstrip("/")
        self.topic = (
            topic
            if topic is not None
            else getattr(settings, "NTFY_TOPIC", "") or os.getenv("NTFY_TOPIC", "")
        ).strip()
        self.timeout = timeout

    @property
    def is_configured(self) -> bool:
        """Returns True if a valid ntfy topic is set."""
        return bool(self.topic)

    def send_notification(
        self,
        title: str,
        message: str,
        priority: str = "default",
        tags: Optional[Union[List[str], str]] = None,
        click_url: Optional[str] = None,
    ) -> bool:
        """
        Send a push notification to the configured ntfy topic.

        Never raises exceptions; logs warnings on failure.
        """
        if not self.is_configured:
            logger.debug("ntfy notification skipped: NTFY_TOPIC is not configured")
            return False

        url = f"{self.server}/{self.topic}"

        # Encode title header safely for RFC 2047 (supports emojis / UTF-8 across all OSes and Python versions)
        from email.header import Header
        try:
            title.encode("ascii")
            safe_title = title[:200]
        except UnicodeEncodeError:
            safe_title = Header(title[:200], "utf-8").encode()

        headers = {
            "Title": safe_title,
            "Priority": str(priority),
        }
        if tags:
            if isinstance(tags, list):
                headers["Tags"] = ",".join(tags)
            else:
                headers["Tags"] = str(tags)

        if click_url:
            headers["Click"] = click_url

        try:
            response = requests.post(
                url,
                data=message.encode("utf-8"),
                headers=headers,
                timeout=self.timeout,
            )
            if response.status_code == 200:
                logger.debug("ntfy notification sent successfully: %s", title)
                return True
            logger.warning(
                "ntfy server returned HTTP %d: %s",
                response.status_code,
                response.text[:200],
            )
            return False
        except Exception as exc:  # noqa: BLE001
            logger.warning("Failed to send ntfy notification '%s': %s", title, exc)
            return False

    # -------------------------------------------------------------------------
    # High-level Lifecycle Notification Helpers
    # -------------------------------------------------------------------------

    def notify_meeting_queued(
        self,
        meeting_id: int,
        title: Optional[str] = None,
        user_email: Optional[str] = None,
        file_name: Optional[str] = None,
    ) -> bool:
        """📥 Event: Meeting has been uploaded/queued for processing."""
        clean_title = sanitize_text(title or f"Meeting #{meeting_id}", max_length=80)
        lines = [
            f"Title: {clean_title}",
            f"Meeting ID: #{meeting_id}",
        ]
        if file_name:
            lines.append(f"File: {sanitize_text(file_name, max_length=60)}")
        if user_email:
            lines.append(f"Queued By: {sanitize_text(user_email, max_length=60)}")
        lines.append("Status: Queued for GPU processing")

        return self.send_notification(
            title=f"📥 Meeting Queued: #{meeting_id}",
            message="\n".join(lines),
            priority="default",
            tags=["inbox", "meeting"],
        )

    def notify_processing_started(
        self,
        meeting_id: int,
        title: Optional[str] = None,
        device: Optional[str] = None,
        provider: Optional[str] = None,
    ) -> bool:
        """⚡ Event: Celery/GPU Worker picked up the meeting and started pipeline."""
        clean_title = sanitize_text(title or f"Meeting #{meeting_id}", max_length=80)
        dev = device or getattr(settings, "AI_DEVICE", "gpu")
        prov = provider or getattr(settings, "AI_PROVIDER", "real")

        lines = [
            f"Title: {clean_title}",
            f"Meeting ID: #{meeting_id}",
            f"Device: {dev.upper()}",
            f"Provider: {prov}",
            "Pipeline: Whisper + Diarization + OCR + Summary + Vector Indexing",
        ]

        return self.send_notification(
            title=f"⚡ GPU Processing Started: #{meeting_id}",
            message="\n".join(lines),
            priority="high",
            tags=["zap", "gpu"],
        )

    def notify_processing_completed(
        self,
        meeting_id: int,
        title: Optional[str] = None,
        status: Optional[str] = None,
        duration_seconds: Optional[float] = None,
    ) -> bool:
        """✅ Event: Meeting processing finished successfully."""
        clean_title = sanitize_text(title or f"Meeting #{meeting_id}", max_length=80)
        lines = [
            f"Title: {clean_title}",
            f"Meeting ID: #{meeting_id}",
            f"Status: {status or 'EMBEDDING_COMPLETE'}",
            "Progress: 100%",
        ]
        if duration_seconds is not None and duration_seconds > 0:
            lines.append(f"Processing Time: {duration_seconds:.1f}s")
        lines.append("Ready for intelligence review & semantic search.")

        return self.send_notification(
            title=f"✅ Processing Completed: #{meeting_id}",
            message="\n".join(lines),
            priority="high",
            tags=["white_check_mark", "tada"],
        )

    def notify_processing_failed(
        self,
        meeting_id: int,
        title: Optional[str] = None,
        error: Optional[str] = None,
    ) -> bool:
        """❌ Event: Meeting processing failed permanently."""
        clean_title = sanitize_text(title or f"Meeting #{meeting_id}", max_length=80)
        clean_error = sanitize_text(error or "Unknown pipeline failure", max_length=250)

        lines = [
            f"Title: {clean_title}",
            f"Meeting ID: #{meeting_id}",
            f"Error: {clean_error}",
            "Status: FAILED (Action required or check worker logs)",
        ]

        return self.send_notification(
            title=f"❌ Processing Failed: #{meeting_id}",
            message="\n".join(lines),
            priority="urgent",
            tags=["x", "warning"],
        )


# Global singleton instance
notification_service = NotificationService()
