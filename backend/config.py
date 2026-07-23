"""
config.py

Centralized application configuration.

Why this file exists:
JWT settings (SECRET_KEY, ALGORITHM, expiry) are needed in several places
(jwt_handler.py, dependencies.py, potentially routes). Instead of every
file calling os.getenv() separately, they all import one shared `settings`
object from here. This is the single source of truth for app config.
"""

import os
from dotenv import load_dotenv

load_dotenv()


class Settings:
    """Simple settings container loaded from environment variables."""

    # ==========================
    # Database
    # ==========================
    DATABASE_URL: str = os.getenv("DATABASE_URL", "")

    # ==========================
    # JWT Authentication
    # ==========================
    SECRET_KEY: str = os.getenv("SECRET_KEY", "")
    ALGORITHM: str = os.getenv("ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(
        os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60")
    )

    # ==========================
    # Supabase Storage
    # ==========================
    SUPABASE_URL: str = os.getenv("SUPABASE_URL", "")
    SUPABASE_SERVICE_ROLE_KEY: str = os.getenv(
        "SUPABASE_SERVICE_ROLE_KEY", ""
    )
    SUPABASE_STORAGE_BUCKET: str = os.getenv(
        "SUPABASE_STORAGE_BUCKET", "meeting-files"
    )

    # ==========================
    # Upload Settings
    # ==========================
    MAX_UPLOAD_SIZE_MB: int = int(
        os.getenv("MAX_UPLOAD_SIZE_MB", "500")
    )

    ALLOWED_MIME_TYPES = [
        "audio/mpeg",
        "audio/wav",
        "audio/mp4",
        "audio/x-m4a",
        "video/mp4",
        "video/quicktime",
    ]

    def __init__(self) -> None:
        # Fail fast if critical secrets are missing
        if not self.SECRET_KEY:
            raise ValueError(
                "SECRET_KEY is not set. Add it to your .env file."
            )

print("Supabase URL:", Settings.SUPABASE_URL)
print("Bucket:", Settings.SUPABASE_STORAGE_BUCKET)
# Import this everywhere:
settings = Settings()