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
from typing import Optional
from dotenv import load_dotenv

# Base .env
load_dotenv()

# Worker/custom environment override (preserves local .env)
_env_file = os.getenv("ENV_FILE")
if _env_file and os.path.exists(_env_file):
    load_dotenv(_env_file, override=True)
elif os.path.exists(".env.worker") and os.getenv("PLENARY_WORKER_MODE") == "production":
    load_dotenv(".env.worker", override=True)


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
    # Google OAuth 2.0
    # ==========================
    GOOGLE_CLIENT_ID: str = os.getenv("GOOGLE_CLIENT_ID", "")
    GOOGLE_CLIENT_SECRET: str = os.getenv("GOOGLE_CLIENT_SECRET", "")
    GOOGLE_REDIRECT_URI: str = os.getenv(
        "GOOGLE_REDIRECT_URI", "http://localhost:8000/auth/google/callback"
    )

    # ==========================
    # GitHub OAuth
    # ==========================
    GITHUB_CLIENT_ID: str = os.getenv("GITHUB_CLIENT_ID", "")
    GITHUB_CLIENT_SECRET: str = os.getenv("GITHUB_CLIENT_SECRET", "")
    GITHUB_REDIRECT_URI: str = os.getenv(
        "GITHUB_REDIRECT_URI", "http://localhost:8000/auth/github/callback"
    )

    # ==========================
    # Email / SMTP (for verification emails)
    # ==========================
    SMTP_HOST: str = os.getenv("SMTP_HOST", "smtp.gmail.com")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USER: str = os.getenv("SMTP_USER", "")
    SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "")
    SMTP_FROM_NAME: str = os.getenv("SMTP_FROM_NAME", "Plenary AI")
    SMTP_FROM_EMAIL: str = os.getenv("SMTP_FROM_EMAIL", "")
    # Base URL of the frontend app — used to build verification / callback links
    FRONTEND_URL: str = os.getenv("FRONTEND_URL", "http://localhost:3000")
    # Verification token TTL (seconds).  Default: 24 hours.
    VERIFICATION_TOKEN_TTL_SECONDS: int = int(
        os.getenv("VERIFICATION_TOKEN_TTL_SECONDS", str(24 * 3600))
    )

    # ==========================
    # Admin Push Notifications (ntfy.sh)
    # ==========================
    NTFY_SERVER: str = os.getenv("NTFY_SERVER", "https://ntfy.sh")
    NTFY_TOPIC: str = os.getenv("NTFY_TOPIC", "")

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
    AI_TEMP_FOLDER: str = os.getenv("AI_TEMP_FOLDER", "meeting_data/temp")
    AI_DEVICE: str = os.getenv("AI_DEVICE", "cpu")  # "auto", "cpu", or "cuda" — default to cpu for Windows stability

    # Whisper ASR
    WHISPER_MODEL: str = os.getenv(
        "WHISPER_MODEL",
        os.getenv("AI_WHISPER_MODEL", "base"),
    )
    WHISPER_COMPUTE_TYPE: str = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
    WHISPER_NUM_WORKERS: int = int(os.getenv("WHISPER_NUM_WORKERS", "1"))
    WHISPER_BEAM_SIZE: int = int(os.getenv("WHISPER_BEAM_SIZE", "5"))

    # Embeddings
    EMBEDDING_MODEL: str = os.getenv(
        "EMBEDDING_MODEL",
        os.getenv(
            "AI_EMBEDDING_MODEL",
            "sentence-transformers/all-MiniLM-L6-v2",
        ),
    )
    EMBEDDING_BATCH_SIZE: int = int(os.getenv("EMBEDDING_BATCH_SIZE", "32"))
    EMBEDDING_DIMENSION: int = int(os.getenv("EMBEDDING_DIMENSION", "384"))

    # Audio preprocessing
    AUDIO_SAMPLE_RATE: int = int(os.getenv("AUDIO_SAMPLE_RATE", "16000"))
    MAX_SEGMENT_LENGTH_SECONDS: int = int(
        os.getenv("MAX_SEGMENT_LENGTH_SECONDS", "600")  # 10 minutes
    )
    SEGMENT_OVERLAP_SECONDS: int = int(os.getenv("SEGMENT_OVERLAP_SECONDS", "10"))
    FFMPEG_PATH: str = os.getenv("FFMPEG_PATH", "")  # empty = use system PATH

    # Speaker diarization
    DIARIZATION_MODEL: str = os.getenv(
        "DIARIZATION_MODEL", "pyannote/speaker-diarization-3.1"
    )
    DIARIZATION_MIN_SPEAKERS: Optional[int] = (
        int(os.getenv("DIARIZATION_MIN_SPEAKERS"))
        if os.getenv("DIARIZATION_MIN_SPEAKERS")
        else None
    )
    DIARIZATION_MAX_SPEAKERS: int = int(os.getenv("DIARIZATION_MAX_SPEAKERS", "10"))
    DIARIZATION_CLUSTERING_THRESHOLD: Optional[float] = (
        float(os.getenv("DIARIZATION_CLUSTERING_THRESHOLD"))
        if os.getenv("DIARIZATION_CLUSTERING_THRESHOLD")
        else None
    )
    DIARIZATION_MIN_CLUSTER_SIZE: Optional[int] = (
        int(os.getenv("DIARIZATION_MIN_CLUSTER_SIZE"))
        if os.getenv("DIARIZATION_MIN_CLUSTER_SIZE")
        else None
    )
    HF_TOKEN: str = os.getenv("HF_TOKEN", "")  # Hugging Face token for pyannote

    # OCR
    OCR_ENGINE: str = os.getenv("OCR_ENGINE", "easyocr")  # "easyocr" or "paddle"
    OCR_LANGUAGE: str = os.getenv("OCR_LANGUAGE", "en")
    OCR_FRAME_INTERVAL_SECONDS: float = float(
        os.getenv("OCR_FRAME_INTERVAL_SECONDS", "5.0")
    )
    TESSERACT_PATH: str = os.getenv("TESSERACT_PATH", "")

    # Groq LLM (legacy fields used by older AI services)
    GROQ_MODEL: str = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
    GROQ_TEMPERATURE: float = float(os.getenv("GROQ_TEMPERATURE", "0.2"))
    GROQ_MAX_TOKENS: int = int(os.getenv("GROQ_MAX_TOKENS", "4096"))

    # Vector search
    VECTOR_SEARCH_TOP_K: int = int(os.getenv("VECTOR_SEARCH_TOP_K", "10"))
    VECTOR_SEARCH_MIN_SCORE: float = float(
        os.getenv("VECTOR_SEARCH_MIN_SCORE", "0.5")
    )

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

    def get_redis_connection_kwargs(self, url: Optional[str] = None) -> dict:
        """
        Return kwargs for redis.from_url / aioredis.from_url.
        Automatically sets ssl_cert_reqs='none' and ssl_check_hostname=False for rediss:// URLs
        to support cloud Redis instances (e.g. Render Key Value, Upstash, AWS) without
        local certificate store errors.
        """
        target_url = url or self.REDIS_URL
        kwargs: dict = {"decode_responses": True}
        if target_url.startswith("rediss://"):
            kwargs["ssl_cert_reqs"] = "none"
            kwargs["ssl_check_hostname"] = False
        return kwargs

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
    MAX_UPLOAD_SIZE_BYTES: int = int(os.getenv("MAX_UPLOAD_SIZE_MB", "500")) * 1024 * 1024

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
    # AI Provider selection
    # ==========================
    # AI_PROVIDER controls which AI backend the processing orchestrator uses.
    #   "mock"  — MockAI (no model weights or API keys required; default for
    #             local dev and CI)
    #   "real"  — Real pipeline: Whisper transcription, speaker diarization,
    #             OCR, semantic chunking, and Groq LLM for summary/insights.
    #             Requires GROQ_API_KEY and Whisper model weights.
    AI_PROVIDER: str = os.getenv("AI_PROVIDER", "real")

    # ==========================
    # Phase 4 — Multi-Agent System
    # ==========================

    # Default LLM model for all agents
    AGENT_LLM_MODEL: str = os.getenv(
        "AGENT_LLM_MODEL", os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
    )

    # Fast model for Supervisor classification
    AGENT_SUPERVISOR_MODEL: str = os.getenv(
        "AGENT_SUPERVISOR_MODEL", os.getenv("GROQ_MODEL", "openai/gpt-oss-20b")
    )

    # Max retries per agent on JSON parse failure
    AGENT_MAX_PARSE_RETRIES: int = int(os.getenv("AGENT_MAX_PARSE_RETRIES", "2"))

    # Whether to use cached agent outputs (skip re-running completed agents)
    AGENT_USE_CACHE: bool = os.getenv("AGENT_USE_CACHE", "true").lower() == "true"

    # ==========================
    # Groq LLM (used in Phase 3 + 4)
    # ==========================
    GROQ_API_KEYS: str = os.getenv("GROQ_API_KEYS", "")
    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
    GROQ_MODEL: str = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
    GROQ_MAX_TOKENS: int = int(os.getenv("GROQ_MAX_TOKENS", "1024"))
    GROQ_TEMPERATURE: float = float(os.getenv("GROQ_TEMPERATURE", "0.2"))

    # ==========================
    # Chunking
    # ==========================
    CHUNK_SIZE_WORDS: int = int(os.getenv("CHUNK_SIZE_WORDS", "120"))
    CHUNK_OVERLAP_WORDS: int = int(os.getenv("CHUNK_OVERLAP_WORDS", "20"))
    CHUNK_MIN_WORDS: int = int(os.getenv("CHUNK_MIN_WORDS", "15"))

    # ==========================
    # Text length limits (DB-20)
    # ==========================
    # Maximum length for transcript text (characters)
    MAX_TRANSCRIPT_CHARS: int = int(
        os.getenv("MAX_TRANSCRIPT_CHARS", "500000")
    )
    # Maximum length for OCR text per frame (characters)
    MAX_OCR_TEXT_CHARS: int = int(
        os.getenv("MAX_OCR_TEXT_CHARS", "10000")
    )
    # Maximum length for action item task text (characters)
    MAX_TASK_CHARS: int = int(
        os.getenv("MAX_TASK_CHARS", "5000")
    )
    # Maximum length for summary text (characters)
    MAX_SUMMARY_CHARS: int = int(
        os.getenv("MAX_SUMMARY_CHARS", "50000")
    )
    # Maximum length for key decision text (characters)
    MAX_DECISION_CHARS: int = int(
        os.getenv("MAX_DECISION_CHARS", "5000")
    )
    # Maximum length for question/answer text (characters)
    MAX_QA_CHARS: int = int(
        os.getenv("MAX_QA_CHARS", "10000")
    )

    # ==========================
    # RAG / Context Builder
    # ==========================
    RAG_MAX_CONTEXT_TOKENS: int = int(
        os.getenv("RAG_MAX_CONTEXT_TOKENS", "4000")
    )

    # ==========================
    # Phase 6 — AI Optimization
    # ==========================

    # --- Prompt Manager ---
    PROMPT_COMPRESSION_ENABLED: bool = os.getenv(
        "PROMPT_COMPRESSION_ENABLED", "false"
    ).lower() == "true"

    # --- Token Manager ---
    TOKEN_MANAGER_MODEL: str = os.getenv("TOKEN_MANAGER_MODEL", "gpt-4")

    # Global fallback token budget for transcript context per agent call.
    # Each agent can also use its own per-agent budget below.
    # Budget reasoning for openai/gpt-oss-120b (8,000 TPM on-demand tier):
    #   system_prompt (~700 tokens) + context (~5,000 tokens) + completion (~1,200 tokens)
    #   = ~6,900 tokens — safely under the 8,000 TPM cap.
    # Keyword filtering typically delivers full semantic coverage at 60-70% of
    # raw character volume, so 5,000 token context covers more ground than it
    # seems when chunks are pre-filtered for relevance.
    TOKEN_MAX_CONTEXT:   int = int(os.getenv("TOKEN_MAX_CONTEXT", "5000"))

    # ── Per-agent transcript token budgets (tokens, NOT chars) ────────────────
    # Each value is the max tokens of transcript context passed to that agent's
    # LLM call. The system prompt + this + expected completion must stay ≤ 8,000.
    # Summarizer gets the most context (broad pass); others are keyword-filtered
    # so they can achieve full coverage with less raw text.
    AGENT_TOKEN_BUDGET_SUMMARIZER:   int = int(os.getenv("AGENT_TOKEN_BUDGET_SUMMARIZER",   "4800"))
    AGENT_TOKEN_BUDGET_ACTION_ITEM:  int = int(os.getenv("AGENT_TOKEN_BUDGET_ACTION_ITEM",  "5200"))
    AGENT_TOKEN_BUDGET_DECISION:     int = int(os.getenv("AGENT_TOKEN_BUDGET_DECISION",     "5200"))
    AGENT_TOKEN_BUDGET_RISK:         int = int(os.getenv("AGENT_TOKEN_BUDGET_RISK",         "5200"))
    # QA uses vector retrieval so the global TOKEN_MAX_CONTEXT applies.
    # Follow-up reads structured JSON outputs (no raw transcript), so no budget needed.

    # ── Keyword hints for per-agent chunk filtering ───────────────────────────
    # These are relevance-boost keywords: chunks containing these words are
    # scored higher during pruning so they survive context budgeting.
    # They are NOT strict filters — all chunks are still considered; these
    # keywords only influence which chunks survive when pruning is needed.
    AGENT_KEYWORDS_ACTION_ITEM: str = os.getenv(
        "AGENT_KEYWORDS_ACTION_ITEM",
        "will,shall,going to,need to,must,should,action,task,assign,owner,"
        "deadline,by,follow up,follow-up,next step,complete,finish,deliver,"
        "responsible,commitment,todo,to-do,ensure,please,can you,would you"
    )
    AGENT_KEYWORDS_DECISION: str = os.getenv(
        "AGENT_KEYWORDS_DECISION",
        "decided,agree,agreed,decision,approved,rejected,approved,conclusion,"
        "confirmed,finalized,resolved,consensus,vote,voted,let's go with,"
        "we will,we'll,official,settled,signed off,confirmed,outcome"
    )
    AGENT_KEYWORDS_RISK: str = os.getenv(
        "AGENT_KEYWORDS_RISK",
        "risk,blocked,blocker,blocking,issue,problem,concern,dependency,depends,"
        "critical,urgent,ASAP,delay,delayed,miss,deadline,escalate,escalation,"
        "fail,failure,stuck,waiting on,bottleneck,unresolved,unknown,unclear,"
        "challenge,obstacle,constraint,caveat,worry,worried,uncertain"
    )
    TOKEN_PRUNE_STRATEGY: str = os.getenv(
        "TOKEN_PRUNE_STRATEGY", "top-scored"
    )  # top-scored | sequential | balanced

    # --- Cost Tracker ---
    COST_TRACKING_ENABLED: bool = os.getenv(
        "COST_TRACKING_ENABLED", "true"
    ).lower() == "true"

    # --- Parallel Execution ---
    AGENT_PARALLEL_ENABLED: bool = os.getenv(
        "AGENT_PARALLEL_ENABLED", "true"
    ).lower() == "true"
    AGENT_DEFAULT_TIMEOUT:  int  = int(os.getenv("AGENT_DEFAULT_TIMEOUT", "30"))  # seconds
    AGENT_PARALLEL_WORKERS: int  = int(os.getenv("AGENT_PARALLEL_WORKERS", "8"))

    # --- Model Router ---
    MODEL_ROUTING_ENABLED:    bool = os.getenv(
        "MODEL_ROUTING_ENABLED", "false"
    ).lower() == "true"
    MODEL_ROUTING_FAST_MODEL:    str = os.getenv(
        "MODEL_ROUTING_FAST_MODEL", os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
    )
    MODEL_ROUTING_QUALITY_MODEL: str = os.getenv(
        "MODEL_ROUTING_QUALITY_MODEL", os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
    )
    MODEL_ROUTING_TOKEN_THRESHOLD: int = int(
        os.getenv("MODEL_ROUTING_TOKEN_THRESHOLD", "2000")
    )

    # --- Response Cache (Redis) ---
    RESPONSE_CACHE_ENABLED: bool = os.getenv(
        "RESPONSE_CACHE_ENABLED", "true"
    ).lower() == "true"
    RESPONSE_CACHE_TTL_SECONDS: int = int(
        os.getenv("RESPONSE_CACHE_TTL_SECONDS", "86400")
    )  # 24 hours default

    # --- Guardrails ---
    GUARDRAILS_ENABLED:          bool  = os.getenv(
        "GUARDRAILS_ENABLED", "true"
    ).lower() == "true"
    GUARDRAILS_INJECTION_CHECK:  bool  = os.getenv(
        "GUARDRAILS_INJECTION_CHECK", "true"
    ).lower() == "true"
    GUARDRAILS_GROUNDING_CHECK:  bool  = os.getenv(
        "GUARDRAILS_GROUNDING_CHECK", "true"
    ).lower() == "true"
    GUARDRAILS_GROUNDING_THRESHOLD: float = float(
        os.getenv("GUARDRAILS_GROUNDING_THRESHOLD", "0.15")
    )

    # --- Monitoring ---
    MONITORING_ENABLED: bool = os.getenv(
        "MONITORING_ENABLED", "true"
    ).lower() == "true"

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