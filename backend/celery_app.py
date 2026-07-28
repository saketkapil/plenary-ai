"""
backend/celery_app.py

Celery application instance for Plenary AI.

All broker/backend URLs are read from settings — never hardcoded here.
Import this module wherever you need to enqueue a task or inspect the app:

    from backend.celery_app import celery_app

To run the worker locally (after Redis is running):
    celery -A backend.celery_app worker --loglevel=info

To run with concurrency 4:
    celery -A backend.celery_app worker --loglevel=info --concurrency=4
"""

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
    # This means if the worker crashes mid-task, RabbitMQ/Redis will
    # re-deliver the message to another worker (late ack = at-least-once).
    task_acks_late=True,

    # Reject (and re-queue) tasks whose worker was killed unexpectedly.
    task_reject_on_worker_lost=True,

    # Prefetch 1 task per worker process so long-running AI jobs don't starve
    # shorter tasks.
    worker_prefetch_multiplier=1,
)
