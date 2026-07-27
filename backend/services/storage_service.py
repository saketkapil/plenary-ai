"""
services/storage_service.py

Handles all interactions with Supabase Storage.
Centralizes file upload, download, deletion, and signed URL generation.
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

# Set up logging
logger = logging.getLogger(__name__)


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
    Creates and returns a Supabase client.
    
    Returns:
        Client: Authenticated Supabase client
        
    Raises:
        HTTPException: If client creation fails
    """
    try:
        return create_client(
            settings.SUPABASE_URL,
            settings.SUPABASE_SERVICE_ROLE_KEY,
        )
    except Exception as exc:
        logger.error(f"Failed to create Supabase client: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Storage service is temporarily unavailable"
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
    Uploads a file to Supabase Storage.

    Falls back to a local filesystem store when Supabase is unavailable,
    which keeps local development and tests working without external DNS.
    """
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

        logger.info(f"Successfully uploaded file: {object_key}")
        return object_key

    except Exception as exc:
        logger.warning(f"Supabase upload failed for {object_key}, using local fallback: {exc}")
        _write_local_file(file_bytes, object_key)
        logger.info(f"Stored file locally: {object_key}")
        return object_key


def delete_file(object_key: str) -> None:
    """
    Deletes a file from storage.

    Removes the object from Supabase when available; otherwise deletes the
    local fallback copy if it exists.
    """
    try:
        client = _get_client()
        bucket = settings.SUPABASE_STORAGE_BUCKET
        client.storage.from_(bucket).remove([object_key])
        logger.info(f"Successfully deleted file: {object_key}")

    except Exception as exc:
        logger.warning(f"Supabase delete failed for {object_key}, trying local cleanup: {exc}")
        local_path = get_local_file_path(object_key)
        if local_path.exists():
            local_path.unlink()
            logger.info(f"Deleted local file: {object_key}")


def generate_signed_url(
    object_key: str,
    expiration_seconds: Optional[int] = None,
) -> str:
    """
    Generates a temporary signed URL for downloading a file.

    Uses a local route for fallback storage so the API remains usable when
    Supabase is unavailable.
    """
    try:
        client = _get_client()
        bucket = settings.SUPABASE_STORAGE_BUCKET

        if expiration_seconds is None:
            expiration_seconds = settings.SIGNED_URL_EXPIRATION_SECONDS

        response = client.storage.from_(bucket).create_signed_url(
            path=object_key,
            expires_in=expiration_seconds,
        )

        if isinstance(response, dict) and 'signedURL' in response:
            signed_url = response['signedURL']
        elif isinstance(response, dict) and 'signedUrl' in response:
            signed_url = response['signedUrl']
        else:
            signed_url = str(response)

        logger.info(f"Generated signed URL for: {object_key}")
        return signed_url

    except Exception as exc:
        logger.warning(f"Supabase signed URL failed for {object_key}, using local fallback: {exc}")
        encoded_key = quote(object_key, safe="/")
        return f"/files/{encoded_key}"


def file_exists(object_key: str) -> bool:
    """
    Checks if a file exists in storage.
    """
    try:
        client = _get_client()
        bucket = settings.SUPABASE_STORAGE_BUCKET
        files = client.storage.from_(bucket).list(path=object_key)
        return len(files) > 0

    except Exception as exc:
        logger.warning(f"Failed to check file existence {object_key}: {exc}")
        return get_local_file_path(object_key).exists()