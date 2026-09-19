"""
backend/services/agents/optimization/response_cache.py

Phase 6.6 — Response Cache.

Redis-backed cache for agent outputs, keyed by a stable transcript hash
so the same meeting transcript always hits the same cache entry.

Cache keys:
    plenary:agent:{transcript_hash}:{capability}:{schema_version}

Features:
  - TTL per capability (configurable, default 24 hours)
  - Transcript hash-based keying (not meeting_id alone — handles reruns)
  - Manual invalidation by meeting_id or transcript hash
  - Hit/miss counters (fed into monitoring)
  - Graceful degradation (Redis down → returns None, never raises)

Public API
----------
    cache = ResponseCache()

    # Check cache
    hit = cache.get(transcript_hash="abc123", capability="summarizer")

    # Store result
    cache.set(transcript_hash="abc123", capability="summarizer", value=output)

    # Invalidate by transcript hash (all capabilities)
    cache.invalidate(transcript_hash="abc123")

    # Invalidate specific capability
    cache.invalidate(transcript_hash="abc123", capability="summarizer")

    # Compute transcript hash from chunks
    h = ResponseCache.compute_transcript_hash(chunks)
"""

from __future__ import annotations

import hashlib
import json
import logging
import threading
import time
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)

# Cache key prefix
_PREFIX = "plenary:agent"

# Default TTL per capability (seconds)
_DEFAULT_TTLS: Dict[str, int] = {
    "summarizer":      86_400,   # 24 hours — summaries rarely change
    "action_item":     86_400,
    "decision":        86_400,
    "risk":            86_400,
    "follow_up":       86_400,
    "insights":        86_400,
    "recommendations": 86_400,
    "qa":              3_600,    # 1 hour — QA answers are context-dependent
    "__default__":     86_400,
}


# ---------------------------------------------------------------------------
# Response Cache
# ---------------------------------------------------------------------------

class ResponseCache:
    """
    Redis-backed agent response cache.

    Degrades gracefully when Redis is unavailable: all get() calls return
    None (cache miss) and set() calls are silently skipped.
    """

    def __init__(
        self,
        redis_url:  Optional[str] = None,
        key_prefix: str           = _PREFIX,
        ttls:       Optional[Dict[str, int]] = None,
        enabled:    bool          = True,
    ) -> None:
        """
        Parameters
        ----------
        redis_url : str, optional
            Redis connection URL. Defaults to settings.REDIS_URL.
        key_prefix : str
            Cache key prefix (default "plenary:agent").
        ttls : dict, optional
            Per-capability TTL overrides.
        enabled : bool
            When False, all ops are no-ops (disabled).
        """
        self._redis_url  = redis_url
        self._prefix     = key_prefix
        self._ttls       = {**_DEFAULT_TTLS, **(ttls or {})}
        self._enabled    = enabled
        self._client     = None
        self._lock       = threading.Lock()
        self._last_failure_time = 0.0

        # Counters
        self._hits   = 0
        self._misses = 0
        self._sets   = 0
        self._errors = 0

    # ------------------------------------------------------------------
    # Core operations
    # ------------------------------------------------------------------

    def get(
        self,
        transcript_hash: str,
        capability:      str,
        schema_version:  str = "1.1",
    ) -> Optional[Any]:
        """
        Retrieve a cached agent output.

        Returns the deserialised Pydantic-compatible dict, or None on miss.
        """
        if not self._enabled:
            return None

        key = self._build_key(transcript_hash, capability, schema_version)

        try:
            client = self._get_client()
            if not client:
                return None

            raw = client.get(key)
            if raw is None:
                with self._lock:
                    self._misses += 1
                logger.debug("CacheCache miss: %s", key)
                return None

            with self._lock:
                self._hits += 1

            data = json.loads(raw)
            logger.debug("Cache hit: %s", key)
            return data

        except Exception as exc:
            with self._lock:
                self._errors += 1
            logger.warning("ResponseCache.get failed: %s", exc)
            return None

    def set(
        self,
        transcript_hash: str,
        capability:      str,
        value:           Any,
        schema_version:  str          = "1.1",
        ttl:             Optional[int] = None,
    ) -> bool:
        """
        Store an agent output in Redis.

        Parameters
        ----------
        value : Any
            Must be JSON-serialisable (Pydantic model or plain dict).
        ttl : int, optional
            Override default TTL (seconds).

        Returns
        -------
        bool
            True on success, False on failure/disabled.
        """
        if not self._enabled:
            return False

        key        = self._build_key(transcript_hash, capability, schema_version)
        expire_sec = ttl or self._ttls.get(capability, self._ttls["__default__"])

        try:
            client = self._get_client()
            if not client:
                return False

            # Serialize: support both Pydantic models and plain dicts
            if hasattr(value, "model_dump"):
                serialised = value.model_dump_json()
            else:
                serialised = json.dumps(value)

            client.setex(key, expire_sec, serialised)
            with self._lock:
                self._sets += 1

            logger.debug(
                "Cache set: %s  ttl=%ds  size=%d bytes",
                key, expire_sec, len(serialised),
            )
            return True

        except Exception as exc:
            with self._lock:
                self._errors += 1
            logger.warning("ResponseCache.set failed: %s", exc)
            return False

    def invalidate(
        self,
        transcript_hash: str,
        capability:      Optional[str] = None,
        schema_version:  str           = "1.1",
    ) -> int:
        """
        Delete cached entry/entries.

        Parameters
        ----------
        transcript_hash : str
        capability : str, optional
            When None, delete ALL capabilities for this hash (pattern delete).

        Returns
        -------
        int
            Number of keys deleted.
        """
        if not self._enabled:
            return 0

        try:
            client = self._get_client()
            if not client:
                return 0

            if capability:
                key   = self._build_key(transcript_hash, capability, schema_version)
                count = client.delete(key)
            else:
                # Pattern delete — all capabilities for this hash
                pattern = f"{self._prefix}:{transcript_hash}:*"
                keys    = client.keys(pattern)
                count   = client.delete(*keys) if keys else 0

            logger.info(
                "Cache invalidate: hash=%s cap=%s deleted=%d",
                transcript_hash[:8], capability, count,
            )
            return count

        except Exception as exc:
            logger.warning("ResponseCache.invalidate failed: %s", exc)
            return 0

    # ------------------------------------------------------------------
    # Stats
    # ------------------------------------------------------------------

    def stats(self) -> Dict[str, int]:
        """Return hit/miss/set/error counters."""
        with self._lock:
            return {
                "hits":   self._hits,
                "misses": self._misses,
                "sets":   self._sets,
                "errors": self._errors,
                "hit_rate": (
                    round(self._hits / (self._hits + self._misses) * 100, 1)
                    if (self._hits + self._misses) > 0 else 0.0
                ),
            }

    def reset_stats(self) -> None:
        with self._lock:
            self._hits = self._misses = self._sets = self._errors = 0

    # ------------------------------------------------------------------
    # Static utilities
    # ------------------------------------------------------------------

    @staticmethod
    def compute_transcript_hash(chunks: List[Dict[str, Any]]) -> str:
        """
        Compute a stable SHA-256 hash of transcript chunk texts.

        The hash is deterministic — same chunks always produce the same
        hash regardless of chunk order within the same content.
        """
        # Sort by chunk_id for determinism
        sorted_chunks = sorted(chunks, key=lambda c: c.get("chunk_id", 0))
        texts = [c.get("text", "") for c in sorted_chunks]
        content = "\n".join(texts)
        return hashlib.sha256(content.encode()).hexdigest()[:32]  # 32-char prefix

    @staticmethod
    def compute_text_hash(text: str) -> str:
        """Compute a short hash of arbitrary text."""
        return hashlib.sha256(text.encode()).hexdigest()[:32]

    # ------------------------------------------------------------------
    # Internal
    # ------------------------------------------------------------------

    def _build_key(
        self,
        transcript_hash: str,
        capability:      str,
        schema_version:  str,
    ) -> str:
        return f"{self._prefix}:{transcript_hash}:{capability}:{schema_version}"

    def _get_client(self):
        """Lazy-load and cache the Redis client."""
        if self._client is not None:
            return self._client

        # Avoid spamming connection attempts if Redis failed recently
        now = time.monotonic()
        if now - self._last_failure_time < 30.0:
            return None

        try:
            import redis
            import ssl
            url = self._redis_url
            if not url:
                from backend.config import settings
                url = settings.REDIS_URL

            if not url:
                return None

            kwargs = settings.get_redis_connection_kwargs(url)

            client = redis.from_url(url, **kwargs)
            # Ping to verify connection before storing client
            client.ping()
            self._client = client
            logger.debug("ResponseCache: connected to Redis at %s", url.split("@")[-1])
            return self._client
        except Exception as exc:
            self._client = None
            self._last_failure_time = time.monotonic()
            logger.warning(
                "ResponseCache: Redis unavailable (%s) — caching disabled for this request",
                exc,
            )
            return None


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------

response_cache = ResponseCache()
