"""
services/meeting_service.py

Business logic for meeting uploads.
"""

from fastapi import UploadFile, HTTPException, status

from sqlalchemy.orm import Session

from backend.models.meeting import Meeting

from backend.config import settings

from backend.services import storage_service

def _validate_file(
    file: UploadFile,
    size_bytes: int,
) -> None:
    """
    Validates uploaded file before sending it to storage.
    """

    # Check MIME type
    if file.content_type not in settings.ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported file type: {file.content_type}",
        )

    # Check file size
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    if size_bytes > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum size of {settings.MAX_UPLOAD_SIZE_MB} MB",
        )

def upload_meeting_file(
    meeting: Meeting,
    file: UploadFile,
    db: Session,
) -> Meeting:
    """
    Uploads a meeting recording and updates the meeting record.
    """

    # Read the uploaded file into memory
    file_bytes = file.file.read()

    # Calculate file size
    size_bytes = len(file_bytes)

    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Filename is missing.",
    )

    if size_bytes == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
    )

    # Validate file
    _validate_file(file, size_bytes)

    # Generate a unique storage path
    object_key = storage_service.build_object_key(
        user_id=meeting.uploaded_by,
        original_filename=file.filename,
    )
    try:
         # Upload file to Supabase Storage
        storage_service.upload_file(
            file_bytes=file_bytes,
            object_key=object_key,
            content_type=file.content_type,
        )

    except Exception as exc:

        meeting.status = "failed"

        db.commit()

        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="File upload to storage failed",
        ) from exc

    # Update database
    meeting.file_key = object_key
    meeting.file_size = size_bytes
    meeting.mime_type = file.content_type
    meeting.status = "uploaded"

    db.commit()
    db.refresh(meeting)

    return meeting