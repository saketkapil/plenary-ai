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

    DATABASE_URL: str = os.getenv("DATABASE_URL", "")
    SECRET_KEY: str = os.getenv("SECRET_KEY", "")
    ALGORITHM: str = os.getenv("ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))

    def __init__(self) -> None:
        # Fail fast if critical secrets are missing, instead of generating
        # invalid tokens later with an empty key.
        if not self.SECRET_KEY:
            raise ValueError(
                "SECRET_KEY is not set. Add it to your .env file, e.g.\n"
                "SECRET_KEY=some_long_random_string"
            )


# Import this single instance everywhere: `from backend.config import settings`
settings = Settings()
