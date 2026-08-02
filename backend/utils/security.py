"""
utils/security.py

Password hashing helpers using bcrypt directly.

passlib 1.7.4 imports Python's deprecated `crypt` module unconditionally on
Python 3.11 (passlib is abandoned; no fix exists upstream).  We use bcrypt
directly instead — same algorithm, zero extra dependencies, no deprecation
warnings.
"""

import bcrypt


def hash_password(password: str) -> str:
    """Hash a plain-text password with bcrypt before storing it in the DB."""
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Check a plain-text password against a stored bcrypt hash."""
    return bcrypt.checkpw(plain_password.encode(), hashed_password.encode())
