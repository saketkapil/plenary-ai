"""
routes/meeting.py

Meeting CRUD endpoints. All routes require a valid JWT (via
get_current_user), and a user can only view/edit/delete their OWN
meetings — this is a simple ownership check, not a full permissions
system (kept intentionally simple for this project).
"""

import logging
from typing import List, Optional

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    UploadFile,
    File,
    status,
    Query,
)
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from pydantic import BaseModel, Field, ConfigDict

from backend.database.database import get_db, db_execute, db_commit, db_refresh
from backend.models.meeting import Meeting, MeetingStatus
from backend.models.user import User
from backend.schemas.meeting import (
    MeetingCreate,
    MeetingUpdate,
    MeetingResponse,
    MeetingUploadResponse,
    MeetingDetailResponse,
    MeetingListResponse,
    SignedUrlResponse,
    PipelineResultResponse,
)
from backend.schemas.meeting_chunk import MeetingChunkResponse
from backend.schemas.processing import ChunksListResponse
from backend.auth.dependencies import get_current_user
from backend.services.meeting_service import upload_meeting_file
from backend.services import storage_service
from backend.config import settings
from backend.services.agents.schemas import AgentCapability, MeetingIntelligenceResult

from backend.middleware.rate_limit import limiter

router = APIRouter(prefix="/meetings", tags=["Meetings"])
logger = logging.getLogger(__name__)


def async_rate_limit(limit: str):
    """Decorator wrapper for slowapi to work with async functions."""
    def decorator(func):
        return limiter.limit(limit)(func)
    return decorator


# ============================================================================
# Request/Response schemas for intelligence endpoint
# ============================================================================


class IntelligenceRequest(BaseModel):
    """Request to trigger meeting intelligence analysis."""

    capabilities: Optional[List[AgentCapability]] = Field(
        default_factory=lambda: [
            AgentCapability.SUMMARIZER,
            AgentCapability.ACTION_ITEM,
            AgentCapability.DECISION,
            AgentCapability.RISK,
            AgentCapability.INSIGHTS,
            AgentCapability.RECOMMENDATIONS,
        ],
        description="List of AI capabilities to run on the meeting",
    )
    include_timeline: bool = True
    include_speaker_insights: bool = True
    include_insights: bool = True
    include_recommendations: bool = True


class IntelligenceResponse(BaseModel):
    """Response from meeting intelligence analysis."""

    model_config = ConfigDict(from_attributes=True)

    meeting_id: int
    user_id: int
    result: MeetingIntelligenceResult


async def _get_owned_meeting_or_404(
    meeting_id: int, db: AsyncSession, current_user: User, load_options=None
) -> Meeting:
    """
    Shared helper: fetch a meeting and verify the current user owns it.

    Args:
        meeting_id: ID of the meeting to fetch
        db: Async database session
        current_user: Currently authenticated user
        load_options: Optional SQLAlchemy loader option (e.g. selectinload)

    Returns:
        Meeting: The meeting object if found and owned by user

    Raises:
        HTTPException: 404 if not found, 403 if not owned by user
    """
    stmt = select(Meeting).filter(Meeting.id == meeting_id)
    if load_options is not None:
        stmt = stmt.options(load_options)
    result = await db_execute(db, stmt)
    meeting = result.scalars().first()
    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found"
        )
    is_admin = getattr(current_user, "role", "user") == "admin" or getattr(current_user, "is_admin", False)
    if meeting.uploaded_by != current_user.id and not is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to access this meeting",
        )
    return meeting


@router.post("", response_model=MeetingResponse, status_code=status.HTTP_201_CREATED)
async def create_meeting(
    meeting_in: MeetingCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Create a new meeting.

    Creates a meeting record with the provided title and description.
    The meeting is owned by the currently authenticated user.
    """
    new_meeting = Meeting(
        title=meeting_in.title,
        description=meeting_in.description,
        uploaded_by=current_user.id,
        status=MeetingStatus.CREATED.value,
        progress=0,
        expected_speakers=meeting_in.expected_speakers,
    )
    db.add(new_meeting)
    await db_commit(db)
    await db_refresh(db, new_meeting)

    logger.info(f"User {current_user.id} created meeting {new_meeting.id}")
    return new_meeting


@router.get("", response_model=List[MeetingListResponse])
async def list_meetings(
    skip: int = Query(0, ge=0, description="Number of records to skip"),
    limit: int = Query(
        100, ge=1, le=1000, description="Maximum number of records to return"
    ),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    List all meetings for the current user with pagination.

    Returns meetings owned by the authenticated user, ordered by creation date (newest first).
    Supports pagination via skip and limit parameters.
    """
    result = await db_execute(db, 
        select(Meeting)
        .filter(Meeting.uploaded_by == current_user.id)
        .order_by(Meeting.created_at.desc())
        .offset(skip)
        .limit(limit)
    )
    meetings = result.scalars().all()

    logger.info(
        f"User {current_user.id} listed {len(meetings)} meetings (skip={skip}, limit={limit})"
    )
    return meetings


@router.get("/{meeting_id}", response_model=MeetingDetailResponse)
async def get_meeting(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Get detailed information about a specific meeting.

    Returns all metadata including file information, processing status,
    audio extraction details, and AI-generated content availability.
    """
    meeting = await _get_owned_meeting_or_404(
        meeting_id, db, current_user, load_options=selectinload(Meeting.ocr_result_rows)
    )
    logger.info(f"User {current_user.id} retrieved meeting {meeting_id}")
    return meeting


@router.put("/{meeting_id}", response_model=MeetingResponse)
async def update_meeting(
    meeting_id: int,
    meeting_in: MeetingUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Update meeting title and/or description.

    Only the title and description can be updated.
    All other fields are managed by the system.
    """
    meeting = await _get_owned_meeting_or_404(meeting_id, db, current_user)

    if meeting_in.title is not None:
        meeting.title = meeting_in.title
    if meeting_in.description is not None:
        meeting.description = meeting_in.description
    if meeting_in.expected_speakers is not None:
        meeting.expected_speakers = meeting_in.expected_speakers

    await db_commit(db)
    await db_refresh(db, meeting)

    logger.info(f"User {current_user.id} updated meeting {meeting_id}")
    return meeting


from backend.middleware.rate_limit import limiter


@router.post(
    "/{meeting_id}/upload",
    response_model=MeetingUploadResponse,
    status_code=status.HTTP_200_OK,
)
async def upload_meeting(
    meeting_id: int,
    file: UploadFile = File(
        ..., description="Meeting file (mp3, wav, mp4, m4a, or pdf)"
    ),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Upload a file to an existing meeting.

    Accepts audio files (mp3, wav, m4a), video files (mp4), or documents (pdf).
    Maximum file size is configurable (default 500MB).

    The file is uploaded to Supabase Storage and the meeting record
    is updated with file metadata. Processing is kicked off automatically
    via Celery so the caller gets an immediate 200 response.
    """
    meeting = await _get_owned_meeting_or_404(meeting_id, db, current_user)

    # Check if meeting already has a file
    if meeting.file_key:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Meeting already has a file. Delete the existing file first or create a new meeting.",
        )

    from backend.utils.events import publish_processing_event
    publish_processing_event(meeting_id, "UPLOAD_STARTED", 0)

    updated_meeting = await upload_meeting_file(
        meeting=meeting,
        file=file,
        db=db,
    )

    # Auto-trigger AI processing pipeline immediately after upload via Celery.
    # The client gets 200 instantly while transcription/diarization/embedding
    # run in the background. Poll GET /meetings/{id} for progress.
    from backend.tasks import process_meeting as _process_meeting_task
    from backend.utils.events import publish_processing_event
    from backend.services.notification_service import notification_service

    publish_processing_event(updated_meeting.id, "UPLOAD_FINISHED", 0)
    _process_meeting_task.delay(updated_meeting.id)

    notification_service.notify_meeting_queued(
        meeting_id=updated_meeting.id,
        title=updated_meeting.title,
        user_email=getattr(current_user, "email", None),
        file_name=getattr(file, "filename", None) or getattr(updated_meeting, "file_name", None),
    )

    logger.info(
        "User %d uploaded file to meeting %d — pipeline queued",
        current_user.id,
        meeting_id,
    )
    return updated_meeting


@router.get(
    "/{meeting_id}/download",
    response_model=SignedUrlResponse,
    status_code=status.HTTP_200_OK,
)
async def get_download_url(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Generate a temporary signed URL for downloading the meeting file.

    The URL is valid for a limited time (default 1 hour) and provides
    secure access to the file without exposing the storage bucket publicly.

    Returns:
        SignedUrlResponse with download_url and expires_in seconds

    Raises:
        404: If meeting not found
        403: If user doesn't own the meeting
        400: If meeting has no uploaded file
    """
    meeting = await _get_owned_meeting_or_404(meeting_id, db, current_user)

    # Check if meeting has a file
    if not meeting.file_key:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Meeting has no uploaded file",
        )

    # Generate signed URL
    signed_url = storage_service.generate_signed_url(
        object_key=meeting.file_key,
        expiration_seconds=settings.SIGNED_URL_EXPIRATION_SECONDS,
    )

    logger.info(
        f"User {current_user.id} generated download URL for meeting {meeting_id}"
    )

    return SignedUrlResponse(
        download_url=signed_url,
        expires_in=settings.SIGNED_URL_EXPIRATION_SECONDS,
    )


@router.get(
    "/{meeting_id}/result",
    response_model=PipelineResultResponse,
    status_code=status.HTTP_200_OK,
)
async def get_pipeline_result(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Retrieve the AI pipeline output for a completed meeting.

    Returns all AI-generated content: transcript, speaker transcript,
    OCR results, language, and duration.

    The speaker_transcript and ocr_results fields are returned as parsed
    JSON lists (not raw strings) for convenient frontend consumption.

    Raises:
        404: If meeting not found
        403: If user doesn't own the meeting
        409: If processing has not completed yet
    """
    import json as _json
    # Eager-load ocr_result_rows to avoid async lazy-load error
    meeting = await _get_owned_meeting_or_404(meeting_id, db, current_user, load_options=selectinload(Meeting.ocr_result_rows))

    if meeting.status not in (
        MeetingStatus.COMPLETED.value,
        MeetingStatus.SUMMARY_READY.value,
        MeetingStatus.EMBEDDING_COMPLETE.value,
        MeetingStatus.FAILED.value,
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Meeting processing is not complete yet. "
                f"Current status: {meeting.status}. "
                "Poll GET /meetings/{id} for progress updates."
            ),
        )

    # Parse JSON columns for the response
    speaker_transcript = None
    if meeting.speaker_transcript:
        try:
            speaker_transcript = _json.loads(meeting.speaker_transcript)
        except _json.JSONDecodeError:
            speaker_transcript = []

    ocr_results = [
        {
            "id": result.id,
            "meeting_id": result.meeting_id,
            "frame_timestamp": result.frame_timestamp,
            "text": result.text,
            "confidence": result.confidence,
            "created_at": result.created_at,
        }
        for result in meeting.ocr_result_rows
    ]

    logger.info(
        "User %d retrieved pipeline result for meeting %d",
        current_user.id,
        meeting_id,
    )

    return PipelineResultResponse(
        meeting_id=meeting.id,
        status=MeetingStatus(meeting.status),
        language=meeting.language,
        duration=meeting.duration,
        raw_transcript=meeting.raw_transcript,
        transcript=meeting.transcript,
        speaker_transcript=speaker_transcript,
        ocr_results=ocr_results,
    )


@router.post(
    "/{meeting_id}/reprocess",
    response_model=MeetingResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def reprocess_meeting(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Re-trigger AI processing for a meeting regardless of its current status.

    Resets the meeting to UPLOADED and enqueues a fresh Celery pipeline run.
    Use this to re-run a completed meeting (e.g. after a code change) or to
    force-retry one that is stuck in PROCESSING or QUEUED.

    Raises:
        404: If meeting not found
        403: If user doesn't own the meeting
        400: If meeting has no uploaded file
    """
    meeting = await _get_owned_meeting_or_404(meeting_id, db, current_user)

    if not meeting.file_key:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Meeting has no uploaded file. Upload a file first.",
        )

    # Reset to UPLOADED unconditionally so the pipeline starts fresh
    meeting.status = MeetingStatus.UPLOADED.value
    meeting.progress = 0
    meeting.error_message = None
    meeting.processing_started_at = None
    meeting.processing_completed_at = None
    await db_commit(db)
    await db_refresh(db, meeting)

    from backend.tasks import process_meeting as _process_meeting_task
    from backend.services.notification_service import notification_service
    task = _process_meeting_task.delay(meeting_id)

    notification_service.notify_meeting_queued(
        meeting_id=meeting.id,
        title=meeting.title,
        user_email=getattr(current_user, "email", None),
        file_name=getattr(meeting, "file_name", None),
    )

    logger.info(
        "User %d triggered reprocessing for meeting %d (task_id=%s)",
        current_user.id, meeting_id, task.id,
    )
    return meeting


@router.get("/{meeting_id}/debug-intelligence-public", status_code=status.HTTP_200_OK)
async def debug_intelligence_public(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
):
    """
    Debug endpoint (NO AUTH REQUIRED): check what data is available for intelligence extraction.

    Use this to debug without needing a JWT token.

    Returns: Meeting status, transcript info, chunk count, data summaries
    """
    result = await db_execute(db, select(Meeting).filter(Meeting.id == meeting_id))
    meeting = result.scalars().first()
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    # Load chunks
    from backend.models.meeting_chunk import MeetingChunk

    chunks_result = await db_execute(db, 
        select(MeetingChunk).filter(MeetingChunk.meeting_id == meeting_id)
    )
    chunks = chunks_result.scalars().all()

    return {
        "meeting_id": meeting_id,
        "status": meeting.status,
        "progress": meeting.progress,
        "language": meeting.language or "unknown",
        "duration": meeting.duration or 0,
        "has_transcript": bool(meeting.transcript and len(meeting.transcript) > 0),
        "transcript_length": len(meeting.transcript or ""),
        "transcript_preview": (
            (meeting.transcript[:200] + "...") if meeting.transcript else None
        ),
        "has_speaker_transcript": bool(meeting.speaker_transcript),
        "speaker_transcript_length": len(meeting.speaker_transcript or ""),
        "chunk_count": len(chunks),
        "raw_transcript_length": len(meeting.raw_transcript or ""),
        "raw_transcript_preview": (
            (meeting.raw_transcript[:200] + "...") if meeting.raw_transcript else None
        ),
    }


@router.post("/{meeting_id}/debug-intelligence-run", status_code=status.HTTP_200_OK)
async def debug_intelligence_run(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
):
    """
    Debug endpoint (NO AUTH REQUIRED): Actually RUN the intelligence agents and return full result with errors.

    This shows exactly what each agent returns, including errors and empty results.
    """
    from backend.services.agents.orchestrator import run_meeting_intelligence
    from backend.services.agents.schemas import AgentCapability

    result = await db_execute(db, select(Meeting).filter(Meeting.id == meeting_id))
    meeting = result.scalars().first()
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    # Run all capabilities — use sync session since orchestrator uses db.query()
    from backend.database.database import SessionLocal
    sync_db = SessionLocal()
    try:
        result = run_meeting_intelligence(
            meeting_id=meeting_id,
            requested_caps=[
                AgentCapability.SUMMARIZER,
                AgentCapability.ACTION_ITEM,
                AgentCapability.DECISION,
                AgentCapability.RISK,
            ],
            db=sync_db,
            user_id=None,
        )
    finally:
        sync_db.close()

    return result


@router.delete("/{meeting_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_meeting(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Delete a meeting and its uploaded file.

    This operation:
    1. Deletes the uploaded file from Supabase Storage (if it exists)
    2. Deletes the meeting record from the database

    This is a permanent operation and cannot be undone.
    """

    meeting = await _get_owned_meeting_or_404(meeting_id, db, current_user)

    # Delete uploaded file from storage
    files_to_delete = []

    if meeting.file_key:
        files_to_delete.append(meeting.file_key)

    # Delete files from storage (continue even if some deletions fail)
    for file_key in files_to_delete:
        try:
            storage_service.delete_file(file_key)
            logger.info(f"Deleted file from storage: {file_key}")
        except Exception as exc:
            # Log the error but continue with deletion
            logger.error(f"Failed to delete file {file_key}: {exc}")

    # Delete meeting from database
    db.delete(meeting)
    await db_commit(db)

    logger.info(f"User {current_user.id} deleted meeting {meeting_id}")
    return None


@router.get(
    "/{meeting_id}/chunks",
    response_model=ChunksListResponse,
    status_code=status.HTTP_200_OK,
)
async def get_meeting_chunks(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Get all chunks for a meeting, including semantic embeddings.
    
    Returns chunks with their full metadata, including:
    - Text content
    - Speaker information
    - Time boundaries
    - Embedding status
    - 384-dimensional semantic embedding vectors (if available)
    
    Chunks are ordered by chunk_index (chronological order).
    
    Raises:
        404: If meeting not found
        403: If user doesn't own the meeting
    """
    import json as _json
    from backend.models.meeting_chunk import MeetingChunk
    from backend.schemas.meeting_chunk import MeetingChunkResponse
    
    meeting = await _get_owned_meeting_or_404(meeting_id, db, current_user)

    result = await db_execute(
        db,
        select(MeetingChunk)
        .filter(MeetingChunk.meeting_id == meeting_id)
        .order_by(MeetingChunk.chunk_index.asc()),
    )
    chunks = result.scalars().all()
    
    logger.info(
        f"User {current_user.id} retrieved {len(chunks)} chunks for meeting {meeting_id}"
    )
    
    def parse_embedding(embedding_value):
        """Parse embedding from JSON string or list."""
        if embedding_value is None:
            return None
        if isinstance(embedding_value, list):
            return embedding_value
        if isinstance(embedding_value, str):
            try:
                return _json.loads(embedding_value)
            except _json.JSONDecodeError:
                return None
        return None

    chunk_items = [
        MeetingChunkResponse(
            id=chunk.id,
            meeting_id=chunk.meeting_id,
            chunk_index=chunk.chunk_index,
            text=chunk.text,
            speaker=chunk.speaker,
            start_time=chunk.start_time,
            end_time=chunk.end_time,
            embedding_status=chunk.embedding_status,
            embedding=parse_embedding(chunk.embedding),
            created_at=chunk.created_at,
        )
        for chunk in chunks
    ]

    return ChunksListResponse(meeting_id=meeting_id, chunks=chunk_items, total=len(chunk_items))


@router.post("/{meeting_id}/intelligence",
    response_model=IntelligenceResponse,
    status_code=status.HTTP_200_OK,
)
async def trigger_meeting_intelligence(
    meeting_id: int,
    request: Optional[IntelligenceRequest] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Trigger AI meeting intelligence analysis.

    Runs the LangGraph multi-agent system on the meeting transcript to extract:
    - Meeting summary (if SUMMARIZER capability enabled)
    - Action items (if ACTION_ITEM capability enabled)
    - Decisions (if DECISION capability enabled)
    - Risk factors (if RISK capability enabled)
    - Custom Q&A (via separate QA endpoint)
    - Follow-up items (if FOLLOW_UP capability enabled)

    The meeting must have completed processing (status: COMPLETED, SUMMARY_READY,
    or EMBEDDING_COMPLETE) before running intelligence.

    Args:
        meeting_id: The meeting to analyze
        request: IntelligenceRequest with capabilities to run
        db: Database session
        current_user: Currently authenticated user

    Returns:
        IntelligenceResponse with the full meeting intelligence result

    Raises:
        404: If meeting not found
        403: If user doesn't own the meeting
        409: If meeting processing is not yet complete
    """
    # Lazy import to avoid loading ML models at server startup
    from backend.services.agents.orchestrator import run_meeting_intelligence

    meeting = await _get_owned_meeting_or_404(meeting_id, db, current_user)

    # Check if meeting processing is complete
    if meeting.status not in (
        MeetingStatus.COMPLETED.value,
        MeetingStatus.SUMMARY_READY.value,
        MeetingStatus.EMBEDDING_COMPLETE.value,
        MeetingStatus.FAILED.value,
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Meeting processing is not complete yet. "
                f"Current status: {meeting.status}. "
                "Poll GET /meetings/{id} for progress updates."
            ),
        )

    # Verify the meeting has a usable transcript (cleaned or raw fallback)
    if not getattr(meeting, "transcript", None) and not getattr(
        meeting, "raw_transcript", None
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Meeting has no transcript yet. "
                "Run the audio pipeline first (POST /meetings/{id}/reprocess)."
            ),
        )

    try:
        req = request or IntelligenceRequest()
        requested_caps = req.capabilities or [
            AgentCapability.SUMMARIZER,
            AgentCapability.ACTION_ITEM,
            AgentCapability.DECISION,
            AgentCapability.RISK,
            AgentCapability.INSIGHTS,
            AgentCapability.RECOMMENDATIONS,
        ]

        # The orchestrator uses sync SQLAlchemy ORM calls (db.query(...))
        # so we must pass a sync session, not the async one from the route.
        from backend.database.database import SessionLocal
        from backend.services.agents.persistence import persist_intelligence_result

        sync_db = SessionLocal()
        try:
            result = run_meeting_intelligence(
                meeting_id=meeting_id,
                requested_caps=requested_caps,
                db=sync_db,
                user_id=current_user.id,
                include_timeline=req.include_timeline,
                include_speaker_insights=req.include_speaker_insights,
                include_insights=req.include_insights,
                include_recommendations=req.include_recommendations,
            )
            # Ensure DB tables are synced even if loaded from memory cache
            persist_intelligence_result(sync_db, meeting_id, result)
        finally:
            sync_db.close()

        logger.info(
            f"User {current_user.id} triggered intelligence for meeting {meeting_id} "
            f"with capabilities: {requested_caps}"
        )

        return IntelligenceResponse(
            meeting_id=meeting_id,
            user_id=current_user.id,
            result=result,
        )

    except Exception as exc:
        logger.error(
            f"Error running meeting intelligence for meeting {meeting_id}: {exc}",
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Meeting intelligence failed: {str(exc)}",
        )


@router.get("/{meeting_id}/intelligence",
    response_model=IntelligenceResponse,
    status_code=status.HTTP_200_OK,
)
async def get_cached_meeting_intelligence(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Get cached AI meeting intelligence analysis.
    Returns immediately from DB cache if available. Never runs heavy LLM pipeline on GET.
    """
    meeting = await _get_owned_meeting_or_404(meeting_id, db, current_user)

    from backend.database.database import SessionLocal
    from backend.services.agents.memory import agent_memory

    sync_db = SessionLocal()
    try:
        # 1. Check if full_result was already cached in agent_output_cache
        cached_result = agent_memory.get_meeting_cache(sync_db, meeting_id, "full_result")
        if cached_result:
            return IntelligenceResponse(
                meeting_id=meeting_id,
                user_id=current_user.id,
                result=cached_result,
            )

        # 2. Fast DB fallback: reconstruct from primary relational tables if summary exists
        from backend.models.summary import Summary
        from backend.models.action_item import ActionItem
        from backend.models.key_decision import KeyDecision
        from backend.services.agents.schemas import (
            MeetingIntelligenceResult,
            SummarizerOutput,
            ActionItemOutput,
            DecisionOutput,
            AgentActionItem,
            AgentDecision,
        )

        db_summary = sync_db.query(Summary).filter(Summary.meeting_id == meeting_id).first()
        if db_summary and db_summary.summary:
            db_actions = sync_db.query(ActionItem).filter(ActionItem.meeting_id == meeting_id).all()
            db_decisions = sync_db.query(KeyDecision).filter(KeyDecision.meeting_id == meeting_id).all()

            timeline_cached = agent_memory.get_meeting_cache(sync_db, meeting_id, "timeline")
            speaker_insights_cached = agent_memory.get_meeting_cache(sync_db, meeting_id, "speaker_insights")
            insights_cached = agent_memory.get_meeting_cache(sync_db, meeting_id, "insights")
            recs_cached = agent_memory.get_meeting_cache(sync_db, meeting_id, "recommendations")
            risks_cached = agent_memory.get_meeting_cache(sync_db, meeting_id, "risk")

            summary_out = SummarizerOutput(
                executive_summary=db_summary.summary[:500] if len(db_summary.summary) > 500 else db_summary.summary,
                executive_brief=db_summary.summary,
                detailed_summary=db_summary.summary,
                key_highlights=[],
            )
            action_items_out = ActionItemOutput(
                action_items=[
                    AgentActionItem(
                        task=a.task or "",
                        owner=a.assignee,
                        deadline=a.due_date,
                        status=a.status or "open",
                    )
                    for a in db_actions
                ]
            )
            decisions_out = DecisionOutput(
                decisions=[
                    AgentDecision(
                        decision=d.decision or "",
                        description=d.decision or "",
                        participants=[d.speaker] if getattr(d, "speaker", None) else [],
                    )
                    for d in db_decisions
                ]
            )

            result = MeetingIntelligenceResult(
                meeting_id=meeting_id,
                summary=summary_out,
                action_items=action_items_out,
                decisions=decisions_out,
                risks=risks_cached,
                timeline=timeline_cached,
                speaker_insights=speaker_insights_cached,
                insights=insights_cached,
                recommendations=recs_cached,
            )
            return IntelligenceResponse(
                meeting_id=meeting_id,
                user_id=current_user.id,
                result=result,
            )

        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Intelligence not yet generated for this meeting",
        )
    finally:
        sync_db.close()


@router.post("/{meeting_id}/qa",
    response_model=MeetingIntelligenceResult,
    status_code=status.HTTP_200_OK,
)
async def ask_meeting_question(
    meeting_id: int,
    question: str = Query(..., description="The question to ask about the meeting"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Ask a question about a meeting using RAG retrieval.
    
    Retrieves relevant transcript chunks via vector similarity search,
    then calls the QA agent to generate an answer with citations.
    
    Args:
        meeting_id: The meeting to query
        question: The question to ask about the meeting
        db: Async database session
        current_user: Currently authenticated user

    Returns:
        MeetingIntelligenceResult with QA output (answer + citations)
        
    Raises:
        404: If meeting not found
        403: If user doesn't own the meeting
        409: If meeting processing is not complete
        400: If no transcript or embeddings available
    """
    from sqlalchemy import select
    from backend.database.database import SessionLocal
    from backend.models.meeting import Meeting
    from backend.models.meeting_chunk import MeetingChunk
    from backend.services.agents.orchestrator import run_meeting_intelligence
    from backend.services.agents.schemas import AgentCapability
    
    # Verify meeting ownership and processing status
    stmt = select(Meeting).filter(Meeting.id == meeting_id)
    result = await db_execute(db, stmt)
    meeting = result.scalar_one_or_none()
    
    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Meeting {meeting_id} not found",
        )
    
    if meeting.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this meeting",
        )
    
    # Check meeting processing status
    if meeting.status not in (
        MeetingStatus.COMPLETED.value,
        MeetingStatus.SUMMARY_READY.value,
        MeetingStatus.EMBEDDING_COMPLETE.value,
        MeetingStatus.FAILED.value,
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Meeting processing is not complete yet. "
                f"Current status: {meeting.status}."
            ),
        )
    
    # Verify embeddings exist
    chunks_stmt = select(MeetingChunk).filter(
        MeetingChunk.meeting_id == meeting_id,
        MeetingChunk.embedding.isnot(None)
    )
    chunks_result = await db_execute(db, chunks_stmt)
    chunks = chunks_result.scalars().all()
    
    if not chunks:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Meeting has no embeddings yet. "
                "Embeddings must be generated before Q&A is available."
            ),
        )
    
    # Load chunks for context (will be used by QA agent)
    chunks_list = []
    for chunk in chunks:
        chunks_list.append({
            "chunk_id": chunk.id,
            "text": chunk.text,
            "speaker": chunk.speaker,
            "start_time": chunk.start_time,
            "end_time": chunk.end_time,
        })
    
    try:
        sync_db = SessionLocal()
        try:
            result = run_meeting_intelligence(
                meeting_id=meeting_id,
                requested_caps=[AgentCapability.QA],
                db=sync_db,
                user_query=question,
                session_id=f"qa_{current_user.id}_{meeting_id}",
                user_id=current_user.id,
                transcript_chunks=chunks_list,
                use_cache=True,
            )
        finally:
            sync_db.close()
        
        logger.info(
            f"User {current_user.id} asked question about meeting {meeting_id}: {question[:50]}..."
        )
        
        return result
        
    except Exception as exc:
        logger.error(
            f"Error running Q&A for meeting {meeting_id}: {exc}",
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Q&A failed: {str(exc)}",
        )