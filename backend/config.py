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
    
    # Signed URL expiration time in seconds (1 hour)
    SIGNED_URL_EXPIRATION_SECONDS: int = int(
        os.getenv("SIGNED_URL_EXPIRATION_SECONDS", "3600")
    )

    # ==========================
    # AI / ML Models
    # ==========================
    AI_MODEL_CACHE_DIR: str = os.getenv(
        "AI_MODEL_CACHE_DIR",
        os.getenv("MODEL_CACHE_DIR", ".cache/ai_models"),
    )
    WHISPER_MODEL: str = os.getenv(
        "WHISPER_MODEL",
        os.getenv("AI_WHISPER_MODEL", "base"),
    )
    WHISPER_COMPUTE_TYPE: str = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
    WHISPER_NUM_WORKERS: int = int(os.getenv("WHISPER_NUM_WORKERS", "1"))
    EMBEDDING_MODEL: str = os.getenv(
        "EMBEDDING_MODEL",
        os.getenv(
            "AI_EMBEDDING_MODEL",
            "sentence-transformers/all-MiniLM-L6-v2",
        ),
    )
    EMBEDDING_BATCH_SIZE: int = int(os.getenv("EMBEDDING_BATCH_SIZE", "32"))
    EMBEDDING_DIMENSION: int = int(os.getenv("EMBEDDING_DIMENSION", "384"))

    # ==========================
    # Redis / Celery
    # ==========================
    REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost:6379/0")
    CELERY_BROKER_URL: str = os.getenv(
        "CELERY_BROKER_URL", os.getenv("REDIS_URL", "redis://localhost:6379/0")
    )
    CELERY_RESULT_BACKEND: str = os.getenv(
        "CELERY_RESULT_BACKEND", os.getenv("REDIS_URL", "redis://localhost:6379/0")
    )

    # ==========================
    # Vector DB
    # ==========================
    VECTOR_DB_URL: str = os.getenv("VECTOR_DB_URL", "")

    # ==========================
    # Celery task limits
    # ==========================
    # Soft limit warns the task; hard limit kills it.  Set generously so real
    # Whisper/OCR jobs (which can take many minutes) aren't killed prematurely.
    CELERY_TASK_SOFT_TIME_LIMIT: int = int(
        os.getenv("CELERY_TASK_SOFT_TIME_LIMIT", str(30 * 60))   # 30 min
    )
    CELERY_TASK_TIME_LIMIT: int = int(
        os.getenv("CELERY_TASK_TIME_LIMIT", str(60 * 60))         # 60 min
    )
    CELERY_MAX_RETRIES: int = int(os.getenv("CELERY_MAX_RETRIES", "3"))
    CELERY_RETRY_BACKOFF: bool = os.getenv("CELERY_RETRY_BACKOFF", "true").lower() == "true"

    # ==========================
    # Upload Settings
    # ==========================
    MAX_UPLOAD_SIZE_MB: int = int(
        os.getenv("MAX_UPLOAD_SIZE_MB", "500")
    )

    # Allowed MIME types for uploads
    # Supports: mp3, wav, mp4, m4a, pdf
    ALLOWED_MIME_TYPES = [
        # Audio formats
        "audio/mpeg",           # .mp3
        "audio/mp3",            # .mp3 (alternative)
        "audio/wav",            # .wav
        "audio/wave",           # .wav (alternative)
        "audio/x-wav",          # .wav (alternative)
        "audio/mp4",            # .m4a
        "audio/x-m4a",          # .m4a
        "audio/m4a",            # .m4a (alternative)
        # Video formats
        "video/mp4",            # .mp4
        "video/quicktime",      # .mov
        # Document formats
        "application/pdf",      # .pdf
    ]
    
    # Allowed file extensions
    ALLOWED_EXTENSIONS = [
        ".mp3",
        ".wav",
        ".mp4",
        ".m4a",
        ".pdf",
        ".mov",  # Sometimes users upload .mov files
    ]

    # ==========================
    # Groq LLM
    # ==========================
    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")

    # ==========================
    # RAG / Context Builder
    # ==========================
    RAG_MAX_CONTEXT_TOKENS: int = int(
        os.getenv("RAG_MAX_CONTEXT_TOKENS", "4000")
    )

    def __init__(self) -> None:
        # Fail fast if critical secrets are missing
        if not self.SECRET_KEY:
            raise ValueError(
                "SECRET_KEY is not set. Add it to your .env file."
            )
        
        if not self.DATABASE_URL:
            raise ValueError(
                "DATABASE_URL is not set. Add it to your .env file."
            )
        
        if not self.SUPABASE_URL or not self.SUPABASE_SERVICE_ROLE_KEY:
            raise ValueError(
                "Supabase credentials are not set. Add SUPABASE_URL and "
                "SUPABASE_SERVICE_ROLE_KEY to your .env file."
            )


# Import this everywhere:
settings = Settings()