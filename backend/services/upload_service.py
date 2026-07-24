"""
Upload Service.

Coordinates:
    1. Validate the incoming file (extension, MIME type, size) via
       backend.utils.file_utils - a pure module with no I/O.
    2. Upload the validated bytes to Supabase Storage via StorageService.
    3. Update the Meeting record (file_key, mime_type, file_size, status,
       updated_at) and commit.

No FastAPI-specific logic lives here - the route (Step 10 / Task 3) only
extracts bytes/filename/content_type from the UploadFile and hands them
to upload_meeting_file().
"""

from __future__ import annotations

import logging

from sqlalchemy.orm import Session

from backend.core.config import settings
from backend.core.exceptions import (
    FileTooLargeException,
    InvalidExtensionException,
    InvalidMimeTypeException,
    StorageUploadException,
)
from backend.models.meeting import Meeting, MeetingStatus
from backend.services.storage_service import StorageService, StorageUploadError
from backend.utils.file_utils import (
    FileTooLargeError,
    UnsupportedExtensionError,
    UnsupportedMimeTypeError,
    generate_storage_key,
    sanitize_filename,
    validate_extension,
    validate_file_size,
    validate_mime_type,
)

logger = logging.getLogger(__name__)


def upload_meeting_file(
    db: Session,
    storage_service: StorageService,
    meeting: Meeting,
    filename: str,
    content_type: str | None,
    file_bytes: bytes,
) -> Meeting:
    """
    Validate and upload a file for an existing meeting, then update the
    meeting record.

    Args:
        db: Active SQLAlchemy session.
        storage_service: Injected StorageService.
        meeting: The Meeting ORM instance this upload belongs to (already
            ownership-checked by the caller/route dependency).
        filename: Original filename from the multipart upload.
        content_type: Reported Content-Type header, may be None/blank.
        file_bytes: Raw file bytes already read from the UploadFile.

    Returns:
        The updated, committed Meeting ORM instance.

    Raises:
        InvalidExtensionException: Extension not in settings.ALLOWED_EXTENSIONS.
        InvalidMimeTypeException: MIME type not in settings.ALLOWED_MIME_TYPES.
        FileTooLargeException: File exceeds settings.MAX_UPLOAD_SIZE_BYTES.
        StorageUploadException: Supabase Storage upload failed.
    """
    safe_filename = sanitize_filename(filename)

    logger.info(
        "Upload started meeting_id=%s filename=%s content_type=%s size=%d",
        meeting.id,
        safe_filename,
        content_type,
        len(file_bytes),
    )

    try:
        validate_extension(safe_filename, settings.ALLOWED_EXTENSIONS)
        validate_mime_type(content_type, settings.ALLOWED_MIME_TYPES, filename=safe_filename)
        validate_file_size(len(file_bytes), settings.MAX_UPLOAD_SIZE_BYTES)
    except UnsupportedExtensionError as exc:
        raise InvalidExtensionException(str(exc)) from exc
    except UnsupportedMimeTypeError as exc:
        raise InvalidMimeTypeException(str(exc)) from exc
    except FileTooLargeError as exc:
        raise FileTooLargeException(str(exc)) from exc

    storage_key = generate_storage_key(meeting.id, safe_filename)
    resolved_content_type = content_type or "application/octet-stream"

    try:
        storage_service.upload_file(storage_key, file_bytes, resolved_content_type)
    except StorageUploadError as exc:
        logger.error("Storage upload failed meeting_id=%s error=%s", meeting.id, exc)
        raise StorageUploadException(str(exc)) from exc

    meeting.file_key = storage_key
    meeting.mime_type = resolved_content_type
    meeting.file_size = len(file_bytes)
    meeting.status = MeetingStatus.UPLOADED.value

    try:
        db.commit()
        db.refresh(meeting)
    except Exception:
        db.rollback()
        # Best-effort cleanup: don't leave an orphaned object in storage
        # if the DB commit that should reference it failed.
        try:
            storage_service.delete_file(storage_key)
        except StorageUploadError:
            logger.error("Failed to roll back orphaned storage object key=%s", storage_key)
        raise

    logger.info("Upload completed meeting_id=%s file_key=%s", meeting.id, storage_key)
    return meeting