"""
backend/middleware/rate_limit.py

Phase 5 Module 7 — API rate limiting using slowapi (Redis-backed).

Limits:
  - POST /auth/login:      5 / minute
  - POST /meetings/upload: 10 / hour
  - POST /meetings/{id}/process: 5 / minute
  - POST /chat:            20 / minute (all chat endpoints)

Returns 429 with Retry-After header when limit is exceeded.

Usage in routes:
    from backend.middleware.rate_limit import limiter

    @router.post("/upload")
    @limiter.limit("10/hour")
    async def upload(...):
        ...
"""

from slowapi import Limiter
from slowapi.util import get_remote_address

from backend.config import settings


# Limiter instance — keyed by client IP (get_remote_address).
# Storage backend is Redis (configured via REDIS_URL).
limiter = Limiter(
    key_func=get_remote_address,
    storage_uri=settings.REDIS_URL,
    strategy="fixed-window",
)
