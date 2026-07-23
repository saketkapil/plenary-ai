"""
services/storage_service.py

Handles all interactions with Supabase Storage.
"""

import uuid

from supabase import create_client, Client

from backend.config import settings


def _get_client() -> Client:
    """
    Creates and returns a Supabase client.
    """

    return create_client(
        settings.SUPABASE_URL,
        settings.SUPABASE_SERVICE_ROLE_KEY,
    )

def build_object_key(
    user_id: int,
    original_filename: str,
) -> str:
    """
    Creates a unique storage path.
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
    """

    client = _get_client()

    bucket = settings.SUPABASE_STORAGE_BUCKET

    client.storage.from_(bucket).upload(
        path=object_key,
        file=file_bytes,
        file_options={
            "content-type": content_type
        },
    )

    return object_key

def delete_file(
    object_key: str,
) -> None:
    """
    Deletes a file from Supabase Storage.
    """

    client = _get_client()

    bucket = settings.SUPABASE_STORAGE_BUCKET

    client.storage.from_(bucket).remove(
        [object_key]
    )