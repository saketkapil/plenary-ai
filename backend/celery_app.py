"""
backend/celery_app.py

Celery application instance for Plenary AI.

All broker/backend URLs are read from settings — never hardcoded here.
Import this module wherever you need to enqueue a task or inspect the app:

    from backend.celery_app import celery_app

To run the worker locally (after Redis is running):

    Windows (REQUIRED — prefork pool crashes with WinError 5):
        celery -A backend.celery_app worker --loglevel=info --pool=solo

    Linux / macOS:
        celery -A backend.celery_app worker --loglevel=info

NOTE: --pool=solo runs tasks in the same process as the worker (no
subprocess spawning).  This avoids the billiard/semaphore WinError 5
that occurs when Windows security policies deny access to shared memory
primitives.  Concurrency is effectively 1, which is fine for dev.
"""

import sys

from celery import Celery

from backend.config import settings

_broker_url = settings.CELERY_BROKER_URL or settings.REDIS_URL or "redis://localhost:6379/0"
_result_backend = settings.CELERY_RESULT_BACKEND or settings.REDIS_URL or "redis://localhost:6379/0"

celery_app = Celery(
    "plenary_ai",
    broker=_broker_url,
    backend=_result_backend,
    include=["backend.tasks"],  # auto-discover task modules
)

# ---------------------------------------------------------------------------
# Celery configuration
# ---------------------------------------------------------------------------
celery_app.conf.update(
    # Serialization
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],

    # Timezone
    timezone="UTC",
    enable_utc=True,

    # Routing: default queue is 'celery'
    task_default_queue="celery",

    # Task time limits — pulled from settings so they can be tuned via env vars
    task_soft_time_limit=settings.CELERY_TASK_SOFT_TIME_LIMIT,
    task_time_limit=settings.CELERY_TASK_TIME_LIMIT,

    # Result expiry — keep task results in Redis for 24 h then evict.
    result_expires=86_400,

    # Acknowledge the message only after the task function returns.
    task_acks_late=True,

    # Reject (and re-queue) tasks whose worker was killed unexpectedly.
    task_reject_on_worker_lost=True,

    # Prefetch 1 task per worker process so long-running AI jobs don't starve
    # shorter tasks.
    worker_prefetch_multiplier=1,

    # Auto-reconnect on startup without deprecation warnings
    broker_connection_retry_on_startup=True,
)

# ---------------------------------------------------------------------------
# SSL / TLS configuration for cloud Redis (Render Key Value / Upstash / AWS)
# ---------------------------------------------------------------------------
if _broker_url.startswith("rediss://"):
    import ssl
    celery_app.conf.update(
        broker_use_ssl={"ssl_cert_reqs": ssl.CERT_NONE},
    )

if _result_backend.startswith("rediss://"):
    import ssl
    celery_app.conf.update(
        redis_backend_use_ssl={"ssl_cert_reqs": ssl.CERT_NONE},
    )

# ---------------------------------------------------------------------------
# Windows: force solo pool to avoid billiard WinError 5 / semaphore errors.
# ---------------------------------------------------------------------------
if sys.platform == "win32":
    celery_app.conf.update(
        worker_pool="solo",
        task_soft_time_limit=None,
    )

# ---------------------------------------------------------------------------
# Celery worker lifecycle signals & Redis heartbeat
# ---------------------------------------------------------------------------
import threading
import time
import logging

_worker_logger = logging.getLogger("backend.celery_worker_heartbeat")
_heartbeat_stop_event = threading.Event()


def _worker_heartbeat_loop() -> None:
    """Background thread running in Celery worker process to maintain Redis heartbeat."""
    while not _heartbeat_stop_event.is_set():
        try:
            from backend.tasks import _get_redis_client
            r = _get_redis_client()
            r.set("plenary:gpu_worker:heartbeat", str(time.time()), ex=20)
            r.set("plenary:gpu_worker:active", "1", ex=20)
        except Exception as exc:
            _worker_logger.debug("Heartbeat error: %s", exc)
        _heartbeat_stop_event.wait(5.0)


try:
    from celery.signals import worker_ready, worker_shutdown, task_prerun

    @worker_ready.connect
    def _on_worker_ready(**kwargs) -> None:
        _heartbeat_stop_event.clear()
        t = threading.Thread(target=_worker_heartbeat_loop, daemon=True, name="GpuWorkerHeartbeat")
        t.start()
        _worker_logger.info("Local GPU worker heartbeat thread started.")

    @worker_shutdown.connect
    def _on_worker_shutdown(**kwargs) -> None:
        _heartbeat_stop_event.set()
        try:
            from backend.tasks import _get_redis_client
            r = _get_redis_client()
            r.delete("plenary:gpu_worker:heartbeat")
            r.delete("plenary:gpu_worker:active")
        except Exception:
            pass

    @task_prerun.connect
    def _on_task_prerun(task_id, task, *args, **kwargs) -> None:
        try:
            from backend.tasks import _get_redis_client
            r = _get_redis_client()
            r.set("plenary:gpu_worker:heartbeat", str(time.time()), ex=30)
            r.set("plenary:gpu_worker:active", "1", ex=30)
        except Exception:
            pass
except Exception:
    pass

