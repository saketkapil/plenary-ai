"""
auth/dependencies.py

Defines `get_current_user`, an async FastAPI dependency that any protected route
can use to require a valid JWT and get the corresponding User object.

Works with both AsyncSession (production) and sync Session (tests).

Email verification enforcement
-------------------------------
Email/password accounts that have NOT yet verified their address are blocked
from all protected endpoints with HTTP 403 until they click the link in the
verification email.  OAuth accounts are always considered verified (the provider
vouches for the email).
"""

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database.database import get_db, db_execute, db_commit, db_refresh
from backend.models.user import User
from backend.auth.jwt_handler import decode_access_token

bearer_scheme = HTTPBearer()


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db = Depends(get_db),
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )

    token = credentials.credentials
    payload = decode_access_token(token)
    if payload is None:
        raise credentials_exception

    user_id = payload.get("sub")
    if user_id is None:
        raise credentials_exception

    # Support both AsyncSession (production) and sync Session (tests).
    stmt = select(User).filter(User.id == int(user_id))
    if isinstance(db, AsyncSession):
        result = await db_execute(db, stmt)
    else:
        result = db.execute(stmt)

    user = result.scalars().first()
    if user is None:
        raise credentials_exception

    return user


async def get_current_verified_user(
    current_user: User = Depends(get_current_user),
) -> User:
    """
    Like ``get_current_user`` but additionally enforces email verification.

    * OAuth users (``oauth_provider`` is set) are always permitted — the
      provider already verified their address.
    * Email/password users must have clicked the verification link
      (``email_verified == True``).

    Use this dependency on any route that requires a fully-activated account
    (uploading meetings, accessing the dashboard, etc.).
    """
    # OAuth users are pre-verified by their provider — skip the check.
    if current_user.oauth_provider:
        return current_user

    if not current_user.email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Email address not verified. "
                "Please check your inbox for the verification email or "
                "request a new one at POST /auth/resend-verification."
            ),
        )
    return current_user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    """
    Reusable dependency that requires the current user to have admin privileges.

    Checks both `role == 'admin'` (Phase 6) and `is_admin == True` (Phase 5
    backward compatibility). Raises 403 Forbidden for non-admin users.
    """
    is_admin = getattr(current_user, "role", "user") == "admin" or getattr(current_user, "is_admin", False)
    if not is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin privileges required",
        )
    return current_user

