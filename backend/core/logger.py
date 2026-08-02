"""
backend/core/logger.py

Phase 5 Module 9 — Distinct logger namespaces.

Usage:
    from backend.core.logger import get_logger

    logger = get_logger("request")      # HTTP request lifecycle
    logger = get_logger("orchestration")# AI agent/orchestration adjacent
    logger = get_logger("system")       # System / infrastructure
    logger = get_logger("worker")       # Celery worker activity

These namespaces sit on top of the stdlib logging hierarchy so existing
logging.getLogger() calls remain unchanged. This module adds structure
without replacing anything.
"""

from __future__ import annotations

import logging
import sys
from typing import Optional


_NAMESPACES = {
    "request":       "plenary.request",
    "orchestration": "plenary.orchestration",
    "system":        "plenary.system",
    "worker":        "plenary.worker",
}


def get_logger(namespace: str, name: Optional[str] = None) -> logging.Logger:
    """
    Return a logger under the appropriate Plenary namespace.

    Args:
        namespace: One of 'request', 'orchestration', 'system', 'worker'.
                   Any unrecognised value falls back to 'plenary.<namespace>'.
        name:      Optional sub-name appended to the namespace, e.g. a module name.

    Returns:
        A standard logging.Logger instance.
    """
    base = _NAMESPACES.get(namespace, f"plenary.{namespace}")
    logger_name = f"{base}.{name}" if name else base
    return logging.getLogger(logger_name)


def configure_logging(level: str = "INFO") -> None:
    """
    Configure the root logger and Plenary namespace loggers.

    Call this once from main.py or the Celery app entry point.
    Installs a StreamHandler to stdout with a structured format.
    """
    fmt = "%(asctime)s | %(levelname)-8s | %(name)s | %(message)s"
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(logging.Formatter(fmt))

    root = logging.getLogger()
    root.setLevel(level)

    if not any(isinstance(h, logging.StreamHandler) for h in root.handlers):
        root.addHandler(handler)

    # Set Plenary namespaces to the configured level
    for ns_logger_name in _NAMESPACES.values():
        ns_logger = logging.getLogger(ns_logger_name)
        ns_logger.setLevel(level)

    logging.getLogger("plenary").setLevel(level)
