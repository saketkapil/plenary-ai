"""
schemas/user.py

Pydantic schemas define the "shape" of data going in and out of the API.
They are deliberately separate from the SQLAlchemy models (models/user.py):
- Models describe the DATABASE table.
- Schemas describe the API request/response payloads.
Keeping them separate means we never accidentally expose fields like
`password_hash` in an API response.
"""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, ConfigDict


class UserCreate(BaseModel):
    """Payload for POST /register."""
    full_name: str
    email: EmailStr
    password: str


class UserLogin(BaseModel):
    """Payload for POST /login."""
    email: EmailStr
    password: str


class UserUpdate(BaseModel):
    """Payload for updating user profile."""
    full_name: str | None = None
    email: EmailStr | None = None


class UserResponse(BaseModel):
    """
    What we send back to the client after register/login/me.
    Notice there is NO password or password_hash field here — that's
    intentional, so credentials never leave the server.
    """
    id: int
    full_name: str
    email: EmailStr
    role: str = "user"
    is_admin: bool = False
    created_at: datetime
    email_verified: bool = False
    oauth_provider: Optional[str] = None

    # Allows Pydantic to read data directly from a SQLAlchemy model
    # instance (e.g. `UserResponse.model_validate(user_obj)`), not just dicts.
    model_config = ConfigDict(from_attributes=True)


class UserRoleUpdate(BaseModel):
    """Payload for PATCH /admin/users/{user_id}/role."""
    role: str  # "user" or "admin"


# ── Email Verification ────────────────────────────────────────────────────────

class EmailVerifyRequest(BaseModel):
    """Payload / query for GET /auth/verify-email."""
    token: str


class ResendVerificationRequest(BaseModel):
    """Payload for POST /auth/resend-verification."""
    email: EmailStr


# ── OAuth Callback ────────────────────────────────────────────────────────────

class OAuthCallbackResponse(BaseModel):
    """Unified response returned after a successful OAuth flow."""
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
    is_new_user: bool = False

