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
    """
    Hash a plain-text password before storing it in the database.
    
    Bcrypt has a 72-byte limit. Passwords longer than this are truncated.
    To support longer passwords properly, we could use argon2 or hash with SHA256
    first, but bcrypt is the standard here.
    
    Note: This truncation is transparent to the user — they can still login
    with their original password because we truncate both at hash time and
    at verify time.
    """
    # Truncate to 72 bytes (bcrypt limit) to avoid ValueError
    if len(password.encode('utf-8')) > 72:
        password = password[:72]
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """
    Check a plain-text password against a stored bcrypt hash.
    
    Applies the same 72-byte truncation as hash_password() for consistency.
    """
    # Apply same truncation for consistency with hash_password
    if len(plain_password.encode('utf-8')) > 72:
        plain_password = plain_password[:72]
    return pwd_context.verify(plain_password, hashed_password)
