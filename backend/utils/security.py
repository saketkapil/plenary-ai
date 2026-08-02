"""
utils/security.py

Password hashing helpers using bcrypt directly (avoiding passlib compatibility issues).
We NEVER store or compare raw passwords — only their bcrypt hash.

IMPORTANT: bcrypt has a 72-byte limit on password length. We truncate
passwords to 72 bytes before hashing/verifying to prevent errors.
"""

import bcrypt

# bcrypt has a hard limit on password length
BCRYPT_MAX_PASSWORD_BYTES = 72


def _truncate_password(password: str) -> bytes:
    """
    Truncate password to bcrypt's 72-byte limit.
    
    Returns the password as bytes, truncated safely to avoid cutting
    multibyte UTF-8 characters in the middle.
    """
    password_bytes = password.encode('utf-8')[:BCRYPT_MAX_PASSWORD_BYTES]
    # Decode and re-encode to ensure we don't have partial UTF-8 sequences
    password_str = password_bytes.decode('utf-8', errors='ignore')
    return password_str.encode('utf-8')


def hash_password(password: str) -> str:
    """
    Hash a plain-text password before storing it in the database.
    
    Uses bcrypt with a cost of 12 (default, takes ~100ms to hash).
    Truncates password to 72 bytes (bcrypt limit) to prevent errors.
    """
    truncated = _truncate_password(password)
    hashed = bcrypt.hashpw(truncated, bcrypt.gensalt(rounds=12))
    return hashed.decode('utf-8')


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """
    Check a plain-text password against a stored bcrypt hash.
    
    Truncates password to 72 bytes (same as hash_password) for consistent verification.
    Returns True if password matches, False otherwise.
    """
    try:
        truncated = _truncate_password(plain_password)
        hashed_bytes = hashed_password.encode('utf-8') if isinstance(hashed_password, str) else hashed_password
        return bcrypt.checkpw(truncated, hashed_bytes)
    except (ValueError, TypeError):
        # Invalid hash format or other bcrypt error
        return False
