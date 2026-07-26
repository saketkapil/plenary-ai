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
    # AI Pipeline — Core
    # ==========================

    # Compute device: "cuda" for GPU, "cpu" for CPU-only.
    # Auto-detects GPU at runtime when set to "auto".
    AI_DEVICE: str = os.getenv("AI_DEVICE", "auto")

    # Local directory for caching downloaded models (Whisper, pyannote, …)
    AI_MODEL_CACHE_DIR: str = os.getenv(
        "AI_MODEL_CACHE_DIR", "./models"
    )

    # Temporary directory for intermediate processing artifacts.
    # Files here are deleted after the pipeline completes.
    AI_TEMP_FOLDER: str = os.getenv(
        "AI_TEMP_FOLDER", "./meeting_data/temp"
    )

    # ==========================
    # AI Pipeline — Whisper ASR
    # ==========================

    # Model size: tiny | base | small | medium | large-v2 | large-v3
      # Model size: tiny | base | small | medium | large-v2 | large-v3
    WHISPER_MODEL: str = os.getenv("WHISPER_MODEL", "medium")

    # CTranslate2 quantization. Options: int8 | int8_float16 | float16 | float32
    # int8 is fastest on CPU; float16 is best on GPU.
    WHISPER_COMPUTE_TYPE: str = os.getenv("WHISPER_COMPUTE_TYPE", "int8")

    # Number of parallel Whisper beam-search workers (higher = more VRAM)
    WHISPER_NUM_WORKERS: int = int(os.getenv("WHISPER_NUM_WORKERS", "1"))

    # Beam size for decoding (5 is the faster-whisper default)
    WHISPER_BEAM_SIZE: int = int(os.getenv("WHISPER_BEAM_SIZE", "5"))

    # ==========================
    # AI Pipeline — Diarization
    # ==========================

    # Hugging Face token to download gated pyannote models.
    HF_TOKEN: str = os.getenv("HF_TOKEN", os.getenv("HUGGINGFACE_TOKEN", ""))

    # pyannote pipeline model identifier on Hugging Face Hub
    DIARIZATION_MODEL: str = os.getenv(
        "DIARIZATION_MODEL", "pyannote/speaker-diarization-3.1"
    )

    # Maximum number of speakers in a meeting (None = auto)
    DIARIZATION_MAX_SPEAKERS: int = int(
        os.getenv("DIARIZATION_MAX_SPEAKERS", "10")
    )

    # ==========================
    # AI Pipeline — OCR
    # ==========================

    # Preferred OCR engine: "paddleocr" or "tesseract"
    OCR_ENGINE: str = os.getenv("OCR_ENGINE", "paddleocr")

    # PaddleOCR language code (e.g. "en", "ch", "fr")
    OCR_LANGUAGE: str = os.getenv("OCR_LANGUAGE", "en")

    # Frame sampling rate for OCR — 1 frame every N seconds of video
    OCR_FRAME_INTERVAL_SECONDS: float = float(
        os.getenv("OCR_FRAME_INTERVAL_SECONDS", "1.0")
    )

    # Tesseract binary path (used only when OCR_ENGINE = "tesseract")
    TESSERACT_PATH: str = os.getenv(
        "TESSERACT_PATH",
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    )

    # ==========================
    # AI Pipeline — Audio Preprocessing
    # ==========================

    # Target sample rate for Whisper
    AUDIO_SAMPLE_RATE: int = int(os.getenv("AUDIO_SAMPLE_RATE", "16000"))

    # Maximum audio segment length in seconds when chunking long recordings
    MAX_SEGMENT_LENGTH_SECONDS: int = int(
        os.getenv("MAX_SEGMENT_LENGTH_SECONDS", "600")
    )

    # Overlap between audio segments in seconds (prevents cut-off words)
    SEGMENT_OVERLAP_SECONDS: int = int(
        os.getenv("SEGMENT_OVERLAP_SECONDS", "5")
    )

    # Absolute path to the ffmpeg binary.
    # If empty, the system PATH is searched automatically.
    FFMPEG_PATH: str = os.getenv("FFMPEG_PATH", "")

    # ==========================
    # Phase 3 — Chunking
    # ==========================

    # Target chunk size in words
    CHUNK_SIZE_WORDS: int = int(os.getenv("CHUNK_SIZE_WORDS", "120"))

    # Overlap between consecutive chunks in words
    CHUNK_OVERLAP_WORDS: int = int(os.getenv("CHUNK_OVERLAP_WORDS", "20"))

    # Minimum words in a chunk before it is merged with the previous one
    CHUNK_MIN_WORDS: int = int(os.getenv("CHUNK_MIN_WORDS", "15"))

    # ==========================
    # Phase 3 — Embeddings
    # ==========================

    # HuggingFace sentence-transformers model for embeddings
    EMBEDDING_MODEL: str = os.getenv(
        "EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2"
    )

    # Dimensionality of the embedding vectors (must match the model)
    EMBEDDING_DIMENSION: int = int(os.getenv("EMBEDDING_DIMENSION", "384"))

    # Maximum sentences per embedding batch (tune for available VRAM)
    EMBEDDING_BATCH_SIZE: int = int(os.getenv("EMBEDDING_BATCH_SIZE", "32"))

    # ==========================
    # Phase 3 — Vector Store
    # ==========================

    # Number of similar chunks to return from a similarity search
    VECTOR_SEARCH_TOP_K: int = int(os.getenv("VECTOR_SEARCH_TOP_K", "5"))

    # Minimum cosine similarity score [0, 1] to include a chunk in results
    VECTOR_SEARCH_MIN_SCORE: float = float(
        os.getenv("VECTOR_SEARCH_MIN_SCORE", "0.3")
    )

    # ==========================
    # Phase 3 — RAG Context
    # ==========================

    # Maximum tokens allowed in the context window sent to the LLM
    RAG_MAX_CONTEXT_TOKENS: int = int(os.getenv("RAG_MAX_CONTEXT_TOKENS", "3000"))

    # ==========================
    # Phase 3 — Groq LLM
    # ==========================

    # Groq API key — required for the chat service
    GROQ_API_KEY: str = os.getenv(
        "GROQ_API_KEY", os.getenv("AI_GROQ_API_KEY", "")
    )

    # Groq model to use for chat completions
    GROQ_MODEL: str = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")

    # Maximum tokens for the LLM answer
    GROQ_MAX_TOKENS: int = int(os.getenv("GROQ_MAX_TOKENS", "1024"))

    # LLM temperature [0.0 – 1.0]
    GROQ_TEMPERATURE: float = float(os.getenv("GROQ_TEMPERATURE", "0.2"))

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