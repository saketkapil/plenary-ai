"""
backend/tests/test_notifications.py

Unit tests for ntfy.sh admin notifications.
"""

from unittest.mock import MagicMock, patch
import pytest

from backend.services.notification_service import (
    NotificationService,
    sanitize_text,
)


class TestNotificationSanitization:
    """Test security and credential sanitization."""

    def test_sanitize_redis_url_with_password(self):
        raw = "Error connecting to redis://:secret12345@render.com:6379/0"
        sanitized = sanitize_text(raw)
        assert "secret12345" not in sanitized
        assert "redis://:***@render.com:6379/0" in sanitized

    def test_sanitize_postgres_url_with_credentials(self):
        raw = "DB failure on postgresql://admin:super_secret_pw@db.supabase.co:5432/plenary"
        sanitized = sanitize_text(raw)
        assert "super_secret_pw" not in sanitized
        assert "postgresql://admin:***@db.supabase.co:5432/plenary" in sanitized

    def test_sanitize_api_keys(self):
        raw = "Failed calling LLM with key gsk_abcdef1234567890abcdef1234567890"
        sanitized = sanitize_text(raw)
        assert "gsk_abcdef1234567890abcdef1234567890" not in sanitized
        assert "[REDACTED_API_KEY]" in sanitized

    def test_sanitize_jwt_token(self):
        raw = "Auth error for token eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.doNotLeakThisSignature"
        sanitized = sanitize_text(raw)
        assert "doNotLeakThisSignature" not in sanitized
        assert "[REDACTED_JWT]" in sanitized

    def test_sanitize_truncates_long_traceback(self):
        raw = "x" * 1000
        sanitized = sanitize_text(raw, max_length=200)
        assert len(sanitized) <= 205
        assert sanitized.endswith("...")


from email.header import decode_header


def _decode_header(header_val: str) -> str:
    parts = decode_header(header_val)
    return "".join(
        p.decode(enc or "utf-8") if isinstance(p, bytes) else p
        for p, enc in parts
    )


class TestNotificationService:
    """Test NotificationService dispatch behavior and resilience."""

    def test_unconfigured_topic_returns_false_quietly(self):
        service = NotificationService(server="https://ntfy.sh", topic="")
        assert not service.is_configured
        # None of these should throw or call requests
        with patch("requests.post") as mock_post:
            assert service.send_notification("Test", "Msg") is False
            assert service.notify_meeting_queued(1, "Test Meeting") is False
            assert service.notify_processing_started(1, "Test Meeting") is False
            assert service.notify_processing_completed(1, "Test Meeting") is False
            assert service.notify_processing_failed(1, "Test Meeting", "Error") is False
            mock_post.assert_not_called()

    def test_notify_meeting_queued_dispatches_correct_payload(self):
        service = NotificationService(server="https://ntfy.sh", topic="test-plenary-topic")
        with patch("requests.post") as mock_post:
            mock_post.return_value.status_code = 200

            res = service.notify_meeting_queued(
                meeting_id=42,
                title="Q3 Strategy Meeting",
                user_email="admin@plenary.ai",
                file_name="strategy.mp4",
            )
            assert res is True
            mock_post.assert_called_once()
            call_url = mock_post.call_args[0][0]
            call_kwargs = mock_post.call_args[1]

            assert call_url == "https://ntfy.sh/test-plenary-topic"
            assert "Q3 Strategy Meeting" in call_kwargs["data"].decode("utf-8")
            assert "strategy.mp4" in call_kwargs["data"].decode("utf-8")
            assert "admin@plenary.ai" in call_kwargs["data"].decode("utf-8")
            assert _decode_header(call_kwargs["headers"]["Title"]) == "📥 Meeting Queued: #42"
            assert call_kwargs["headers"]["Tags"] == "inbox,meeting"
            assert call_kwargs["headers"]["Priority"] == "default"

    def test_notify_processing_started_dispatches_correct_payload(self):
        service = NotificationService(server="https://ntfy.sh", topic="test-plenary-topic")
        with patch("requests.post") as mock_post:
            mock_post.return_value.status_code = 200

            res = service.notify_processing_started(
                meeting_id=101,
                title="Board Meeting",
                device="cuda",
                provider="real",
            )
            assert res is True
            mock_post.assert_called_once()
            call_kwargs = mock_post.call_args[1]

            assert _decode_header(call_kwargs["headers"]["Title"]) == "⚡ GPU Processing Started: #101"
            assert call_kwargs["headers"]["Tags"] == "zap,gpu"
            assert call_kwargs["headers"]["Priority"] == "high"
            body = call_kwargs["data"].decode("utf-8")
            assert "Board Meeting" in body
            assert "CUDA" in body

    def test_notify_processing_completed_dispatches_correct_payload(self):
        service = NotificationService(server="https://ntfy.sh", topic="test-plenary-topic")
        with patch("requests.post") as mock_post:
            mock_post.return_value.status_code = 200

            res = service.notify_processing_completed(
                meeting_id=101,
                title="Board Meeting",
                status="EMBEDDING_COMPLETE",
                duration_seconds=45.2,
            )
            assert res is True
            mock_post.assert_called_once()
            call_kwargs = mock_post.call_args[1]

            assert _decode_header(call_kwargs["headers"]["Title"]) == "✅ Processing Completed: #101"
            assert call_kwargs["headers"]["Tags"] == "white_check_mark,tada"
            assert call_kwargs["headers"]["Priority"] == "high"
            body = call_kwargs["data"].decode("utf-8")
            assert "45.2s" in body

    def test_notify_processing_failed_dispatches_correct_payload(self):
        service = NotificationService(server="https://ntfy.sh", topic="test-plenary-topic")
        with patch("requests.post") as mock_post:
            mock_post.return_value.status_code = 200

            res = service.notify_processing_failed(
                meeting_id=101,
                title="Board Meeting",
                error="Out of CUDA memory on GPU 0",
            )
            assert res is True
            mock_post.assert_called_once()
            call_kwargs = mock_post.call_args[1]

            assert _decode_header(call_kwargs["headers"]["Title"]) == "❌ Processing Failed: #101"
            assert call_kwargs["headers"]["Tags"] == "x,warning"
            assert call_kwargs["headers"]["Priority"] == "urgent"
            body = call_kwargs["data"].decode("utf-8")
            assert "Out of CUDA memory" in body

    def test_network_exception_does_not_raise(self):
        """Notification failure must NEVER crash or raise in the caller."""
        service = NotificationService(server="https://ntfy.sh", topic="test-plenary-topic")
        with patch("requests.post", side_effect=Exception("Connection timed out")):
            # Should catch exception and return False
            res = service.send_notification("Title", "Message")
            assert res is False

    def test_non_200_response_returns_false(self):
        service = NotificationService(server="https://ntfy.sh", topic="test-plenary-topic")
        with patch("requests.post") as mock_post:
            mock_post.return_value.status_code = 500
            mock_post.return_value.text = "Internal Server Error"
            res = service.send_notification("Title", "Message")
            assert res is False


class TestTaskNotificationIntegration:
    """Test notification calls during Celery task lifecycle."""

    def test_on_failure_triggers_notification(self):
        from backend.tasks import ProcessMeetingTask

        task = ProcessMeetingTask()
        with patch("backend.tasks._mark_meeting_failed"), \
             patch("backend.tasks._publish_event"), \
             patch("backend.tasks._get_meeting_title", return_value="Failed Strategy Sync"), \
             patch("backend.tasks.notification_service.notify_processing_failed") as mock_notify:
            task.on_failure(
                Exception("CUDA out of memory"),
                task_id="task-123",
                args=[99],
                kwargs={},
                einfo=None,
            )
            mock_notify.assert_called_once_with(
                meeting_id=99,
                title="Failed Strategy Sync",
                error="CUDA out of memory",
            )

