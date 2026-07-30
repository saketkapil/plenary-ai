"""
auth/dependencies.py

Defines `get_current_user`, an async FastAPI dependency that any protected route
can use to require a valid JWT and get the corresponding User object.

Usage in a route:
    @router.get("/me")
    async def me(current_user: User = Depends(get_current_user)):
        return current_user
"""

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database.database import get_db
from backend.models.user import User
from backend.auth.jwt_handler import decode_access_token

# HTTPBearer gives Swagger UI a simple "paste your raw token" field in the
# Authorize popup. (OAuth2PasswordBearer, used previously, assumes a login
# endpoint that accepts form-encoded username/password — which doesn't match
# our custom JSON-based /login route, so its Authorize flow never worked.)
bearer_scheme = HTTPBearer()


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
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

    # Use async query with select() instead of db.query()
    result = await db.execute(select(User).filter(User.id == int(user_id)))
    user = result.scalars().first()
    if user is None:
        raise credentials_exception

    return user
