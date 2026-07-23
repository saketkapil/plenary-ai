"""
auth/jwt_handler.py

Low-level JWT creation and decoding. This file doesn't know anything
about FastAPI routes or the database — it just turns a dict of claims
into a signed token, and back again. That separation makes it easy to
unit test in isolation.
"""

from datetime import datetime, timedelta, timezone
from typing import Optional

from jose import jwt, JWTError

from backend.config import settings


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """
    Create a signed JWT.

    `data` typically looks like {"sub": "<user_id>"} — "sub" (subject) is
    the JWT-standard claim for "who does this token belong to".
    """
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_access_token(token: str) -> Optional[dict]:
    """
    Decode and verify a JWT. Returns the payload dict if valid,
    or None if the token is invalid, tampered with, or expired.
    """
    try:
        return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except JWTError:
        return None
