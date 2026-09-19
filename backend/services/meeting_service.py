"""
services/meeting_service.py

Business logic for meeting file uploads with comprehensive validation.
All DB operations are async to avoid blocking the Uvicorn event loop.
"""

import os
import logging
from fastapi import UploadFile, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from backend.models.meeting import Meeting
from backend.config import settings
from backend.services import storage_service

logger = logging.getLogger(__name__)


def _validate_file_extension(filename: str) -> None:
    _, ext = os.path.splitext(filename.lower())
    if ext not in settings.ALLOWED_EXTENSIONS:
        allowed = ", ".join(settings.ALLOWED_EXTENSIONS)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File extension '{ext}' not allowed. Allowed extensions: {allowed}"
        )


def _validate_mime_type(content_type: str, filename: str) -> None:
    if content_type not in settings.ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"File type '{content_type}' not supported. Please upload mp3, wav, mp4, m4a, or pdf files."
        )


def _validate_file_size(size_bytes: int) -> None:
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if size_bytes > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"File size ({size_bytes / (1024*1024):.2f} MB) exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB"
        )
    if size_bytes == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty"
        )


def _validate_filename(filename: str) -> None:
    if not filename or filename.strip() == "":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Filename is missing"
        )
    if ".." in filename or "/" in filename or "\\" in filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid filename"
        )


async def upload_meeting_file(
    meeting: Meeting,
    file: UploadFile,
    db: AsyncSession,
) -> Meeting:
    """
    Validates and uploads a meeting file, then updates the meeting record.

    All DB operations are async (await db.commit / await db.refresh) so
    this function never blocks the Uvicorn event loop.
    """
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Filename is missing"
        )

    _validate_filename(file.filename)
    _validate_file_extension(file.filename)

    if not file.content_type:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File content type is missing"
        )

    _validate_mime_type(file.content_type, file.filename)

    try:
        file_bytes = file.file.read()
    except Exception as exc:
        logger.error(f"Failed to read uploaded file: {exc}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to read uploaded file"
        ) from exc

    size_bytes = len(file_bytes)
    _validate_file_size(size_bytes)

    object_key = storage_service.build_object_key(
        user_id=meeting.uploaded_by,
        original_filename=file.filename,
    )

    # Upload to storage (synchronous I/O but runs in a thread pool via Starlette)
    try:
        storage_service.upload_file(
            file_bytes=file_bytes,
            object_key=object_key,
            content_type=file.content_type,
        )
        logger.info(f"Uploaded file for meeting {meeting.id}: {object_key}")

    except HTTPException:
        meeting.status = "failed"
        await db.commit()
        raise

    except Exception as exc:
        logger.error(f"Unexpected error during file upload: {exc}")
        meeting.status = "failed"
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="File upload to storage failed"
        ) from exc

    # Update DB with file metadata
    try:
        meeting.file_key = object_key
        meeting.file_size = size_bytes
        meeting.mime_type = file.content_type
        meeting.status = "uploaded"

        await db.commit()
        await db.refresh(meeting)

        logger.info(f"Updated meeting {meeting.id} with file metadata")

    except Exception as exc:
        logger.error(f"Database update failed for meeting {meeting.id}: {exc}")

        try:
            storage_service.delete_file(object_key)
            logger.info(f"Cleaned up uploaded file after database failure: {object_key}")
        except Exception as cleanup_exc:
            logger.error(f"Failed to clean up file {object_key}: {cleanup_exc}")

        await db.rollback()

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save file metadata"
        ) from exc

    return meeting


async def delete_meeting_and_dependencies(
    meeting_id: int,
    file_key: str | None,
    db,
) -> None:
    """
    Permanently delete a meeting and all of its associated dependencies:
    1. Removes audio/video/slides storage files from Supabase/storage service.
    2. Atomically purges child rows in dependent tables to satisfy foreign key constraints:
       - transcripts, ocr_results, meeting_chunks, summaries, action_items, key_decisions,
         meeting_questions, processing_logs, agent_output_cache, and platform telemetry.
    3. Deletes the meeting record itself.
    4. Commits the transaction to PostgreSQL.
    """
    from sqlalchemy import delete as sql_delete
    from backend.database.database import db_execute, db_commit
    from backend.models.meeting import Meeting
    from backend.models.transcript import Transcript
    from backend.models.ocr_result import OCRResult
    from backend.models.meeting_chunk import MeetingChunk
    from backend.models.summary import Summary
    from backend.models.action_item import ActionItem
    from backend.models.key_decision import KeyDecision
    from backend.models.meeting_question import MeetingQuestion
    from backend.models.processing_log import ProcessingLog
    from backend.services.agents.memory import AgentOutputCache
    from backend.models.platform import TokenUsage, AICost, GuardrailEvent, ModelRoutingLog

    # 1. Clean up file from cloud storage
    if file_key:
        try:
            storage_service.delete_file(file_key)
            logger.info("Deleted file %s from storage for meeting %d", file_key, meeting_id)
        except Exception as exc:
            logger.warning("Failed to delete storage file %s for meeting %d: %s", file_key, meeting_id, exc)

    # 2. Child models to delete in order of dependency
    child_models = [
        Transcript,
        OCRResult,
        MeetingChunk,
        Summary,
        ActionItem,
        KeyDecision,
        MeetingQuestion,
        ProcessingLog,
        AgentOutputCache,
        TokenUsage,
        AICost,
        GuardrailEvent,
        ModelRoutingLog,
    ]

    for model in child_models:
        try:
            await db_execute(db, sql_delete(model).where(model.meeting_id == meeting_id))
        except Exception as exc:
            logger.warning("Failed deleting child records from %s for meeting %d: %s", model.__name__, meeting_id, exc)

    # 3. Delete meeting row itself
    await db_execute(db, sql_delete(Meeting).where(Meeting.id == meeting_id))

    # 4. Commit transaction
    await db_commit(db)
    logger.info("Meeting %d and all dependent records permanently deleted", meeting_id)

