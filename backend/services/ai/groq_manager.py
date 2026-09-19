"""
backend/services/ai/groq_manager.py

Centralized Groq API Client with Multi-Key Rotation and Model Fallback.
Features:
- Reads multiple API keys from GROQ_API_KEYS or GROQ_API_KEY (comma-separated or list).
- Thread-safe round-robin and on-failure key rotation.
- Automatically catches 429 rate limits (TPD/TPM exceeded) and switches to the next available key.
- Graceful model fallback if a specific model tier is throttled.
- Enforces token/prompt budget bounds to prevent rate limit spikes.
"""

from __future__ import annotations

import logging
import threading
import time
from typing import Any, Dict, List, Optional

from groq import Groq
from backend.config import settings

logger = logging.getLogger(__name__)

# Preferred models ordered by highest token capacity and context window:
# 1. openai/gpt-oss-120b (131,072 context window - top capability)
# 2. openai/gpt-oss-20b  (131,072 context window - separate daily token quota)
# 3. qwen/qwen3.8-27b    (131,042 context window - separate daily token quota)
# 4. groq/compound       (131,072 context window - 70,000 TPM)
# 5. groq/compound-mini  (131,072 context window - 70,000 TPM)
FALLBACK_MODELS = [
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "qwen/qwen3.8-27b",
    "groq/compound",
    "groq/compound-mini",
]


class GroqKeyManager:
    """Manages a pool of Groq API keys with automatic failover and rotation."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._current_index = 0
        self._keys: List[str] = self._load_keys()
        # Track cooldown timestamp per key: {key: cooldown_until_timestamp}
        self._cooldowns: Dict[str, float] = {}

    def _load_keys(self) -> List[str]:
        keys: List[str] = []
        raw_multi = getattr(settings, "GROQ_API_KEYS", None) or ""
        raw_single = getattr(settings, "GROQ_API_KEY", None) or ""

        candidates = f"{raw_multi},{raw_single}".split(",")
        for k in candidates:
            k = k.strip()
            if k and k not in keys:
                keys.append(k)
        return keys

    def reload_keys(self) -> None:
        with self._lock:
            self._keys = self._load_keys()
            self._current_index = 0
            logger.info("[GroqKeyManager] Reloaded %d Groq API key(s)", len(self._keys))

    @property
    def key_count(self) -> int:
        return len(self._keys)

    def get_current_key(self) -> Optional[str]:
        with self._lock:
            if not self._keys:
                return None
            now = time.time()
            # Try to find a key not in cooldown
            for _ in range(len(self._keys)):
                key = self._keys[self._current_index]
                if self._cooldowns.get(key, 0) < now:
                    return key
                self._current_index = (self._current_index + 1) % len(self._keys)
            # If all are in cooldown, return current key anyway
            return self._keys[self._current_index]

    def rotate_key(self, failed_key: Optional[str] = None, cooldown_seconds: float = 60.0) -> Optional[str]:
        with self._lock:
            if not self._keys:
                return None
            now = time.time()
            if failed_key and failed_key in self._keys:
                self._cooldowns[failed_key] = now + cooldown_seconds
                logger.warning(
                    "[GroqKeyManager] Key ...%s placed on cooldown for %.0fs",
                    failed_key[-6:] if len(failed_key) >= 6 else failed_key,
                    cooldown_seconds,
                )

            self._current_index = (self._current_index + 1) % len(self._keys)
            new_key = self._keys[self._current_index]
            logger.info(
                "[GroqKeyManager] Switched to key ...%s (slot %d of %d)",
                new_key[-6:] if len(new_key) >= 6 else new_key,
                self._current_index + 1,
                len(self._keys),
            )
            return new_key

    def create_chat_completion(
        self,
        messages: List[Dict[str, str]],
        model: Optional[str] = None,
        max_tokens: Optional[int] = None,
        temperature: Optional[float] = None,
        json_mode: bool = False,
        stop: Optional[List[str]] = None,
    ) -> str:
        """
        Execute chat completion with key rotation and model fallback.
        Tries across all available keys; on 429 rate limit, moves to the next key.
        """
        if not self._keys:
            # Re-check settings in case env was updated
            self.reload_keys()
            if not self._keys:
                raise RuntimeError("No Groq API keys configured. Please set GROQ_API_KEY in .env.")

        primary_model = model or getattr(settings, "GROQ_MODEL", "openai/gpt-oss-120b")
        model_candidates = [primary_model]
        for fb in FALLBACK_MODELS:
            if fb not in model_candidates:
                model_candidates.append(fb)

        max_tok = max_tokens or getattr(settings, "GROQ_MAX_TOKENS", 1024)
        temp = temperature if temperature is not None else getattr(settings, "GROQ_TEMPERATURE", 0.2)

        last_error = None
        total_keys = len(self._keys)

        # Try across models and keys
        for active_model in model_candidates:
            attempts_for_model = 0
            while attempts_for_model < total_keys:
                current_key = self.get_current_key()
                if not current_key:
                    break

                try:
                    client = Groq(api_key=current_key)
                    kwargs: Dict[str, Any] = {
                        "model": active_model,
                        "messages": messages,
                        "max_tokens": max_tok,
                        "temperature": temp,
                    }
                    if json_mode:
                        kwargs["response_format"] = {"type": "json_object"}
                    if stop:
                        kwargs["stop"] = stop

                    resp = client.chat.completions.create(**kwargs)
                    content = resp.choices[0].message.content or ""
                    return content.strip()

                except Exception as exc:
                    err_str = str(exc).lower()
                    is_rate_limit = "429" in err_str or "rate limit" in err_str or "tokens" in err_str or "quota" in err_str
                    is_auth_error = "401" in err_str or "invalid api key" in err_str or "unauthorized" in err_str

                    if is_rate_limit or is_auth_error:
                        logger.warning(
                            "[GroqKeyManager] Key ...%s hit %s on model %s. Rotating to next key.",
                            current_key[-6:] if len(current_key) >= 6 else current_key,
                            "rate limit (429)" if is_rate_limit else "auth error",
                            active_model,
                        )
                        self.rotate_key(current_key, cooldown_seconds=120.0 if is_rate_limit else 600.0)
                        attempts_for_model += 1
                        last_error = exc
                        continue
                    else:
                        # Model error or formatting error — try next model
                        logger.warning("[GroqKeyManager] Model %s failed: %s. Trying fallback model.", active_model, exc)
                        last_error = exc
                        break

        raise RuntimeError(f"All Groq keys and models exhausted. Last error: {last_error}")


# Global singleton instance
groq_key_manager = GroqKeyManager()
