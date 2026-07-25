"""
services/storage_service.py

Handles all interactions with Supabase Storage.
Centralizes file upload, download, deletion, and signed URL generation.

Local-fallback behaviour
------------------------
When SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are placeholder values (the
default .env shipped with the project), every Supabase call will fail with a
DNS/connection error.  This is expected in local development.

All public functions fall back to the local filesystem automatically and log
at DEBUG level so the console stays clean.  A single INFO line is emitted on
the very first local-fallback write so developers know which storage path is
being used, but subsequent fallback operations are silent unless something
genuinely goes wrong.
"""

import logging
import os
import uuid
from pathlib import Path
from typing import Optional
from urllib.parse import quote

from supabase import Client, create_client
from fastapi import HTTPException, status

from backend.config import settings

logger = logging.getLogger(__name__)

# Printed once on first local-fallback write to orient the developer.
_local_fallback_announced = False


def _is_supabase_configured() -> bool:
    """
    Return True only when both the URL and service-role key look like real
    Supabase credentials (not the placeholder strings shipped in the default
    .env template).
    """
    url = settings.SUPABASE_URL or ""
    key = settings.SUPABASE_SERVICE_ROLE_KEY or ""
    placeholder_url = "your-project-id" in url or url == ""
    placeholder_key = "your-service-role-key" in key or key == ""
    return not (placeholder_url or placeholder_key)


def _get_storage_root() -> Path:
    configured_root = os.getenv("LOCAL_STORAGE_ROOT")
    if configured_root:
        return Path(configured_root).expanduser().resolve()
    return Path(__file__).resolve().parents[2] / "local_storage"


def get_local_file_path(object_key: str) -> Path:
    normalized_key = object_key.replace("\\", "/").strip("/")
    if not normalized_key or normalized_key in {".", ".."}:
        raise ValueError("Invalid object key")

    parts = [part for part in normalized_key.split("/") if part not in {"", "."}]
    if any(part == ".." for part in parts):
        raise ValueError("Invalid object key")

    return _get_storage_root().joinpath(*parts)


def _write_local_file(file_bytes: bytes, object_key: str) -> Path:
    local_path = get_local_file_path(object_key)
    local_path.parent.mkdir(parents=True, exist_ok=True)
    local_path.write_bytes(file_bytes)
    return local_path


def _get_client() -> Client:
    """
    Create and return a Supabase client.

    Raises HTTPException (503) if the client cannot be created — this should
    only happen when Supabase is reachable but misconfigured, not when the
    placeholder credentials are in use (those are caught earlier by
    _is_supabase_configured()).
    """
    try:
        return create_client(
            settings.SUPABASE_URL,
            settings.SUPABASE_SERVICE_ROLE_KEY,
        )
    except Exception as exc:
        logger.debug("Failed to create Supabase client: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Storage service is temporarily unavailable",
        ) from exc


def build_object_key(
    user_id: int,
    original_filename: str,
) -> str:
    """
    Creates a unique storage path for a file.
    
    Format: users/{user_id}/meetings/{unique_id}/{filename}
    
    Args:
        user_id: ID of the user uploading the file
        original_filename: Original name of the uploaded file
        
    Returns:
        str: Unique object key for storage
    """
    unique_id = uuid.uuid4().hex
    
    return (
        f"users/{user_id}/"
        f"meetings/{unique_id}/"
        f"{original_filename}"
    )


def upload_file(
    file_bytes: bytes,
    object_key: str,
    content_type: str,
) -> str:
    """
    Upload a file to Supabase Storage.

    Falls back to the local filesystem when Supabase is unconfigured or
    unreachable, keeping local development and CI working without an active
    Supabase project.
    """
    global _local_fallback_announced

    if _is_supabase_configured():
        try:
            client = _get_client()
            bucket = settings.SUPABASE_STORAGE_BUCKET

            client.storage.from_(bucket).upload(
                path=object_key,
                file=file_bytes,
                file_options={
                    "content-type": content_type,
                    "upsert": "false",
                },
            )
            logger.info("Uploaded to Supabase Storage: %s", object_key)
            return object_key

        except HTTPException:
            raise
        except Exception as exc:
            # Real Supabase is configured but something went wrong — warn loudly.
            logger.warning(
                "Supabase upload failed for '%s', falling back to local storage: %s",
                object_key, exc,
            )

    # Local fallback path
    if not _local_fallback_announced:
        storage_root = _get_storage_root()
        logger.info(
            "Supabase Storage not configured — using local fallback at '%s'",
            storage_root,
        )
        _local_fallback_announced = True

    _write_local_file(file_bytes, object_key)
    logger.debug("Stored file locally: %s", object_key)
    return object_key


def delete_file(object_key: str) -> None:
    """
    Delete a file from storage.

    Attempts Supabase when configured; otherwise removes the local copy.
    """
    if _is_supabase_configured():
        try:
            client = _get_client()
            bucket = settings.SUPABASE_STORAGE_BUCKET
            client.storage.from_(bucket).remove([object_key])
            logger.info("Deleted from Supabase Storage: %s", object_key)
            return
        except HTTPException:
            raise
        except Exception as exc:
            logger.warning(
                "Supabase delete failed for '%s', trying local cleanup: %s",
                object_key, exc,
            )

    # Local fallback
    local_path = get_local_file_path(object_key)
    if local_path.exists():
        local_path.unlink()
        logger.debug("Deleted local file: %s", object_key)


def generate_signed_url(
    object_key: str,
    expiration_seconds: Optional[int] = None,
) -> str:
    """
    Generate a temporary signed URL for downloading a file.

    Falls back to the local /files/ route when Supabase is not configured.
    """
    if expiration_seconds is None:
        expiration_seconds = settings.SIGNED_URL_EXPIRATION_SECONDS

    if _is_supabase_configured():
        try:
            client = _get_client()
            bucket = settings.SUPABASE_STORAGE_BUCKET
            response = client.storage.from_(bucket).create_signed_url(
                path=object_key,
                expires_in=expiration_seconds,
            )

            if isinstance(response, dict) and "signedURL" in response:
                signed_url = response["signedURL"]
            elif isinstance(response, dict) and "signedUrl" in response:
                signed_url = response["signedUrl"]
            else:
                signed_url = str(response)

            logger.debug("Generated signed URL for: %s", object_key)
            return signed_url

        except HTTPException:
            raise
        except Exception as exc:
            logger.warning(
                "Supabase signed URL failed for '%s', using local fallback: %s",
                object_key, exc,
            )

    # Local fallback — serve via the /files/{key} route in main.py
    encoded_key = quote(object_key, safe="/")
    logger.debug("Returning local file URL for: %s", object_key)
    return f"/files/{encoded_key}"


def file_exists(object_key: str) -> bool:
    """Check whether a file exists in storage."""
    if _is_supabase_configured():
        try:
            client = _get_client()
            bucket = settings.SUPABASE_STORAGE_BUCKET
            files = client.storage.from_(bucket).list(path=object_key)
            return len(files) > 0
        except Exception as exc:
            logger.debug("file_exists check failed for '%s': %s", object_key, exc)

    return get_local_file_path(object_key).exists()