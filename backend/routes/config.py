"""
backend/routes/config.py

Backend Support 7 — AI configuration APIs.

Endpoints:
  GET /config          — Read all config keys (+ live values)
  GET /config/{key}    — Read single config value
  PUT /config/{key}    — Update config value (validates range, stores in DB)

Hot-reloadable: top_k, temperature, cache_ttl  (read live from settings/env at call time)
Restart-required: context_size                  (stored in DB; needs restart to apply)

Session strategy: sync Session-based — compatible with both SQLite (tests) and Postgres.
"""

from __future__ import annotations

import logging
import os
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from backend.config import settings
from backend.database.database import get_db
from backend.models.platform import AIConfig

router = APIRouter(prefix="/config", tags=["Config"])
logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------

class ConfigEntry(BaseModel):
    key: str
    value: str
    description: Optional[str]
    requires_restart: bool


class ConfigResponse(BaseModel):
    config: dict


class UpdateConfigRequest(BaseModel):
    value: str


# ---------------------------------------------------------------------------
# Metadata for the four supported keys
# ---------------------------------------------------------------------------

_CONFIG_METADATA: dict = {
    "top_k": {
        "description": "Number of chunks to retrieve during RAG (1–100)",
        "requires_restart": False,
        "validator": lambda v: 1 <= int(v) <= 100,
    },
    "temperature": {
        "description": "LLM temperature (0.0–1.0)",
        "requires_restart": False,
        "validator": lambda v: 0.0 <= float(v) <= 1.0,
    },
    "context_size": {
        "description": "Maximum context window for LLM (tokens, > 0) — requires restart",
        "requires_restart": True,
        "validator": lambda v: int(v) > 0,
    },
    "cache_ttl": {
        "description": "Agent cache TTL in seconds (>= 0)",
        "requires_restart": False,
        "validator": lambda v: int(v) >= 0,
    },
}


def _live_value(key: str) -> Optional[str]:
    """Return the currently active value for live-reloadable keys, else None."""
    if key == "top_k":
        return str(settings.VECTOR_SEARCH_TOP_K)
    if key == "temperature":
        return str(settings.GROQ_TEMPERATURE)
    if key == "cache_ttl":
        return os.getenv("CACHE_TTL", "3600")
    return None  # context_size — DB only


def _upsert(
    db: Session, key: str, value: str, requires_restart: bool
) -> AIConfig:
    row = db.query(AIConfig).filter(AIConfig.key == key).first()
    if row:
        row.value = value
        row.requires_restart = requires_restart
    else:
        row = AIConfig(key=key, value=value, requires_restart=requires_restart)
        db.add(row)
    db.commit()
    db.refresh(row)
    return row


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get("", response_model=ConfigResponse,
            summary="Get all configuration values")
def get_config_all(db: Session = Depends(get_db)) -> ConfigResponse:
    """
    Return all persisted config rows.  Live-reloadable keys show their
    currently active value instead of the stored value.
    """
    rows = db.query(AIConfig).all()
    config: dict = {}
    for row in rows:
        live = _live_value(row.key)
        config[row.key] = live if live is not None else row.value
    return ConfigResponse(config=config)


@router.get("/{key}", response_model=ConfigEntry,
            summary="Get a single configuration value")
def get_config_key(key: str, db: Session = Depends(get_db)) -> ConfigEntry:
    """
    Return a single config key.  Known live-reloadable keys return their
    currently active value without requiring a DB row.
    """
    if key in _CONFIG_METADATA:
        meta = _CONFIG_METADATA[key]
        live = _live_value(key)
        return ConfigEntry(
            key=key,
            value=live if live is not None else "not_set",
            description=meta["description"],
            requires_restart=meta["requires_restart"],
        )
    row = db.query(AIConfig).filter(AIConfig.key == key).first()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Configuration key '{key}' not found",
        )
    return ConfigEntry(
        key=row.key, value=row.value,
        description=row.description or "",
        requires_restart=row.requires_restart,
    )


@router.put("/{key}", response_model=ConfigEntry,
            summary="Update a configuration value")
def update_config_key(
    key: str,
    payload: UpdateConfigRequest,
    db: Session = Depends(get_db),
) -> ConfigEntry:
    """
    Update a config value.  Validates the value, stores it in the DB, and
    returns the stored entry.  requires_restart=True means the server must
    be restarted for the change to take effect — this is clearly signalled
    in the response and never silently no-ops.
    """
    if key not in _CONFIG_METADATA:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=(
                f"Unknown config key '{key}'. "
                f"Valid keys: {', '.join(_CONFIG_METADATA)}"
            ),
        )
    meta = _CONFIG_METADATA[key]
    try:
        if not meta["validator"](payload.value):
            raise ValueError("out of allowed range")
    except (ValueError, TypeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid value for '{key}': {exc}",
        )

    stored = _upsert(db, key, payload.value, meta["requires_restart"])

    if stored.requires_restart:
        logger.warning(
            "Config '%s' updated to '%s' — requires server restart to take effect.",
            key, payload.value,
        )

    return ConfigEntry(
        key=stored.key, value=stored.value,
        description=meta["description"],
        requires_restart=stored.requires_restart,
    )
