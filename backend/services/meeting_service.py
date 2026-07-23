"""
services/meeting_service.py

Business logic for meeting file uploads with comprehensive validation.
"""

import os
import logging
from fastapi import UploadFile, HTTPException, status
from sqlalchemy.orm import Session

from backend.models.meeting import Meeting
from backend.config import settings
from backend.services import storage_service

# Set up logging
logger = logging.getLogger(__name__)


def _validate_file_extension(filename: str) -> None:
    """
    Validates that the file has an allowed extension.
    
    Args:
        filename: Name of the uploaded file
        
    Raises:
        HTTPException: If file extension is not allowed
    """
    _, ext = os.path.splitext(filename.lower())
    
    if ext not in settings.ALLOWED_EXTENSIONS:
        allowed = ", ".join(settings.ALLOWED_EXTENSIONS)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File extension '{ext}' not allowed. Allowed extensions: {allowed}"
        )


def _validate_mime_type(content_type: str, filename: str) -> None:
    """
    Validates that the file has an allowed MIME type.
    
    Args:
        content_type: MIME type of the uploaded file
        filename: Name of the uploaded file (for error messages)
        
    Raises:
        HTTPException: If MIME type is not allowed
    """
    if content_type not in settings.ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"File type '{content_type}' not supported. Please upload mp3, wav, mp4, m4a, or pdf files."
        )


def _validate_file_size(size_bytes: int) -> None:
    """
    Validates that the file size is within allowed limits.
    
    Args:
        size_bytes: Size of the file in bytes
        
    Raises:
        HTTPException: If file is too large
    """
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    
    if size_bytes > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File size ({size_bytes / (1024*1024):.2f} MB) exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB"
        )
    
    if size_bytes == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty"
        )


def _validate_filename(filename: str) -> None:
    """
    Validates that the filename is present and not suspicious.
    
    Args:
        filename: Name of the uploaded file
        
    Raises:
        HTTPException: If filename is invalid
    """
    if not filename or filename.strip() == "":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Filename is missing"
        )
    
    # Check for path traversal attempts
    if ".." in filename or "/" in filename or "\\" in filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid filename"
        )


def upload_meeting_file(
    meeting: Meeting,
    file: UploadFile,
    db: Session,
) -> Meeting:
    """
    Uploads a meeting file and updates the meeting record.
    
    This function:
    1. Validates the file (extension, MIME type, size)
    2. Uploads to Supabase Storage
    3. Updates the database record
    4. Handles rollback on failure
    
    Args:
        meeting: Meeting object to attach the file to
        file: Uploaded file from FastAPI
        db: Database session
        
    Returns:
        Meeting: Updated meeting object
        
    Raises:
        HTTPException: For validation errors or upload failures
    """
    # Validate filename
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Filename is missing"
        )
    
    _validate_filename(file.filename)
    
    # Validate file extension
    _validate_file_extension(file.filename)
    
    # Validate MIME type
    if not file.content_type:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File content type is missing"
        )
    
    _validate_mime_type(file.content_type, file.filename)
    
    # Read the uploaded file into memory
    try:
        file_bytes = file.file.read()
    except Exception as exc:
        logger.error(f"Failed to read uploaded file: {exc}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to read uploaded file"
        ) from exc
    
    # Validate file size
    size_bytes = len(file_bytes)
    _validate_file_size(size_bytes)
    
    # Generate a unique storage path
    object_key = storage_service.build_object_key(
        user_id=meeting.uploaded_by,
        original_filename=file.filename,
    )
    
    # Upload file to Supabase Storage
    try:
        storage_service.upload_file(
            file_bytes=file_bytes,
            object_key=object_key,
            content_type=file.content_type,
        )
        
        logger.info(f"Uploaded file for meeting {meeting.id}: {object_key}")
        
    except HTTPException:
        # Re-raise HTTP exceptions from storage service
        meeting.status = "failed"
        db.commit()
        raise
        
    except Exception as exc:
        # Catch any unexpected errors
        logger.error(f"Unexpected error during file upload: {exc}")
        meeting.status = "failed"
        db.commit()
        
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="File upload to storage failed"
        ) from exc
    
    # Update database with file metadata
    try:
        meeting.file_key = object_key
        meeting.file_size = size_bytes
        meeting.mime_type = file.content_type
        meeting.status = "uploaded"
        
        db.commit()
        db.refresh(meeting)
        
        logger.info(f"Updated meeting {meeting.id} with file metadata")
        
    except Exception as exc:
        # If database update fails, try to clean up the uploaded file
        logger.error(f"Database update failed for meeting {meeting.id}: {exc}")
        
        try:
            storage_service.delete_file(object_key)
            logger.info(f"Cleaned up uploaded file after database failure: {object_key}")
        except Exception as cleanup_exc:
            logger.error(f"Failed to clean up file {object_key}: {cleanup_exc}")
        
        # Rollback the database transaction
        db.rollback()
        
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save file metadata"
        ) from exc
    
    return meeting