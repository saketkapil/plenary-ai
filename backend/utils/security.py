"""
utils/security.py

Password hashing helpers, built on passlib's bcrypt scheme.
We NEVER store or compare raw passwords — only their bcrypt hash.
"""

from passlib.context import CryptContext

# CryptContext handles the hashing algorithm details for us, and supports
# transparently upgrading to a new scheme later if needed (deprecated="auto").
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(password: str) -> str:
    """Hash a plain-text password before storing it in the database."""
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Check a plain-text password against a stored bcrypt hash."""
    return pwd_context.verify(plain_password, hashed_password)
