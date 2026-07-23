"""
routes/meeting.py

Meeting CRUD endpoints. All routes require a valid JWT (via
get_current_user), and a user can only view/edit/delete their OWN
meetings — this is a simple ownership check, not a full permissions
system (kept intentionally simple for this project).
"""

from typing import List

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from sqlalchemy.orm import Session

from backend.database.database import get_db
from backend.models.meeting import Meeting
from backend.models.user import User
from backend.schemas.meeting import (
    MeetingCreate,
    MeetingUpdate,
    MeetingResponse,
    MeetingUploadResponse,
)
from backend.auth.dependencies import get_current_user
from backend.services.meeting_service import upload_meeting_file

router = APIRouter(prefix="/meetings", tags=["Meetings"])


def _get_owned_meeting_or_404(meeting_id: int, db: Session, current_user: User) -> Meeting:
    """Shared helper: fetch a meeting and verify the current user owns it."""
    meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")
    if meeting.uploaded_by != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to access this meeting")
    return meeting


@router.post("", response_model=MeetingResponse, status_code=status.HTTP_201_CREATED)
def create_meeting(
    meeting_in: MeetingCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    new_meeting = Meeting(
        title=meeting_in.title,
        description=meeting_in.description,
        uploaded_by=current_user.id,
    )
    db.add(new_meeting)
    db.commit()
    db.refresh(new_meeting)
    return new_meeting


@router.get("", response_model=List[MeetingResponse])
def list_meetings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return db.query(Meeting).filter(Meeting.uploaded_by == current_user.id).all()


@router.get("/{meeting_id}", response_model=MeetingResponse)
def get_meeting(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return _get_owned_meeting_or_404(meeting_id, db, current_user)


@router.put("/{meeting_id}", response_model=MeetingResponse)
def update_meeting(
    meeting_id: int,
    meeting_in: MeetingUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    meeting = _get_owned_meeting_or_404(meeting_id, db, current_user)

    if meeting_in.title is not None:
        meeting.title = meeting_in.title
    if meeting_in.description is not None:
        meeting.description = meeting_in.description

    db.commit()
    db.refresh(meeting)
    return meeting


@router.delete("/{meeting_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_meeting(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    meeting = _get_owned_meeting_or_404(meeting_id, db, current_user)
    db.delete(meeting)
    db.commit()
    return None

@router.post(
    "/{meeting_id}/upload",
    response_model=MeetingUploadResponse,
)
def upload_meeting(
    meeting_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Upload a meeting recording.
    """

    meeting = _get_owned_meeting_or_404(
        meeting_id,
        db,
        current_user,
    )

    updated_meeting = upload_meeting_file(
        meeting=meeting,
        file=file,
        db=db,
    )

    return updated_meeting
