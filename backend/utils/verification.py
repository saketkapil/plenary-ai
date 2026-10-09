"""
backend/utils/verification.py

Helpers for generating, storing, and validating one-time email-verification
tokens that are stored directly on the User row.

Token design
------------
* 64 bytes of ``secrets.token_urlsafe`` → 86-character URL-safe string.
* Stored in ``User.verification_token`` (unique, indexed).
* Expiry stored in ``User.verification_token_expires_at``.
* After a successful verification the token and expiry are cleared (one-time use).
"""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.config import settings
from backend.database.database import db_execute, db_commit, db_refresh
from backend.models.user import User


def generate_verification_token() -> str:
    """Return a cryptographically random URL-safe verification token."""
    return secrets.token_urlsafe(64)


async def assign_verification_token(db: AsyncSession, user: User) -> str:
    """
    Generate a fresh token, persist it on the user row, and return the token.

    Calling this on a user who already has an unexpired token replaces it,
    which effectively invalidates the old link (useful for resend-verification).
    """
    token = generate_verification_token()
    expires_at = datetime.now(timezone.utc) + timedelta(
        seconds=settings.VERIFICATION_TOKEN_TTL_SECONDS
    )
    user.verification_token = token
    user.verification_token_expires_at = expires_at
    db.add(user)
    await db_commit(db)
    await db_refresh(db, user)
    return token


async def verify_token(db: AsyncSession, token: str) -> Optional[User]:
    """
    Look up and validate a verification token.

    Returns the matching ``User`` if:
    - The token exists in the DB.
    - It has not expired.

    Returns ``None`` otherwise.  The caller must call ``consume_token`` if they
    want to mark the user as verified (kept separate so tests can inspect state).
    """
    stmt = select(User).filter(User.verification_token == token)
    result = await db_execute(db, stmt)
    user: Optional[User] = result.scalars().first()
    if user is None:
        return None
    # Check expiry (handle naive datetimes from SQLite in tests)
    expires = user.verification_token_expires_at
    if expires is None:
        return None
    now = datetime.now(timezone.utc)
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if now > expires:
        return None
    return user


async def consume_token(db: AsyncSession, user: User) -> None:
    """
    Mark the user as verified and clear the one-time token.

    Must be called after a successful ``verify_token`` lookup.
    """
    user.email_verified = True
    user.verification_token = None
    user.verification_token_expires_at = None
    db.add(user)
    await db_commit(db)
    await db_refresh(db, user)
