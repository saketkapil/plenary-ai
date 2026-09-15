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

celery_app = Celery(
    "plenary_ai",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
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

    # Task time limits — pulled from settings so they can be tuned via env vars
    # without a code change.  Set generously: real Whisper/OCR jobs are slow.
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
)

# ---------------------------------------------------------------------------
# SSL / TLS configuration for cloud Redis (Render Key Value / Upstash / AWS)
# ---------------------------------------------------------------------------
if settings.CELERY_BROKER_URL.startswith("rediss://"):
    import ssl
    celery_app.conf.update(
        broker_use_ssl={"ssl_cert_reqs": ssl.CERT_NONE},
        redis_backend_use_ssl={"ssl_cert_reqs": ssl.CERT_NONE},
    )

# ---------------------------------------------------------------------------
# Windows: force solo pool to avoid billiard WinError 5 / semaphore errors.
# The prefork pool spawns child processes using Windows semaphores, which
# are blocked by many AV / security policies.  Solo pool runs everything
# in-process — concurrency=1 but perfectly fine for development.
# ---------------------------------------------------------------------------
if sys.platform == "win32":
    celery_app.conf.update(
        worker_pool="solo",
        # Soft time limits use SIGUSR1 which doesn't exist on Windows — disable.
        task_soft_time_limit=None,
    )
