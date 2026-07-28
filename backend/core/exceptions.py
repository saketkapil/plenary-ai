"""
backend/core/exceptions.py

Phase 2 exception hierarchy for meeting processing.

Hierarchy
---------
ProcessingException (base — HTTP 500)
  ├── TranscriptionException    (HTTP 422)
  ├── OCRException              (HTTP 422)
  ├── EmbeddingException        (HTTP 422)
  ├── SummaryException          (HTTP 422)
  └── StorageException          (HTTP 503)

All exceptions carry an optional `detail` string that is surfaced in the
JSON error body returned to API clients.

The companion `add_exception_handlers(app)` function wires FastAPI
exception handlers that map each type to the right HTTP status code and a
consistent JSON body:

    {
        "error": "<exception class name>",
        "detail": "<human-readable message>"
    }

Usage
-----
In main.py:
    from backend.core.exceptions import add_exception_handlers
    add_exception_handlers(app)

In Celery tasks / service code:
    from backend.core.exceptions import TranscriptionException
    raise TranscriptionException("Whisper returned empty output")
"""

from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse


# ---------------------------------------------------------------------------
# Exception hierarchy
# ---------------------------------------------------------------------------

class ProcessingException(Exception):
    """
    Base class for all meeting-processing exceptions.

    Maps to HTTP 500 (Internal Server Error) unless a more-specific
    subclass is matched first.
    """
    http_status: int = 500

    def __init__(self, detail: str = "An unexpected processing error occurred.") -> None:
        super().__init__(detail)
        self.detail = detail


class TranscriptionException(ProcessingException):
    """
    Raised when audio/video transcription fails.

    Typical causes: corrupt file, unsupported codec, Whisper error.
    Maps to HTTP 422 — the input was received but cannot be processed.
    """
    http_status: int = 422

    def __init__(self, detail: str = "Transcription failed.") -> None:
        super().__init__(detail)


class OCRException(ProcessingException):
    """
    Raised when OCR extraction fails.

    Typical causes: unreadable document, unsupported image format.
    Maps to HTTP 422.
    """
    http_status: int = 422

    def __init__(self, detail: str = "OCR extraction failed.") -> None:
        super().__init__(detail)


class EmbeddingException(ProcessingException):
    """
    Raised when vector embedding generation fails.

    Typical causes: embedding model unavailable, malformed chunk text.
    Maps to HTTP 422.
    """
    http_status: int = 422

    def __init__(self, detail: str = "Embedding generation failed.") -> None:
        super().__init__(detail)


class SummaryException(ProcessingException):
    """
    Raised when LLM summary / insight extraction fails.

    Typical causes: LLM API timeout, rate limit, empty transcript.
    Maps to HTTP 422.
    """
    http_status: int = 422

    def __init__(self, detail: str = "Summary generation failed.") -> None:
        super().__init__(detail)


class StorageException(ProcessingException):
    """
    Raised when reading from or writing to object storage fails.

    Typical causes: Supabase/S3 unavailable, missing credentials, quota exceeded.
    Maps to HTTP 503 — a downstream dependency is unavailable.
    """
    http_status: int = 503

    def __init__(self, detail: str = "Storage service unavailable.") -> None:
        super().__init__(detail)


# Convenience tuple used by Celery autoretry_for — covers all retryable
# infrastructure failures without catching broad Exception.
RETRYABLE_EXCEPTIONS = (
    TranscriptionException,
    OCRException,
    EmbeddingException,
    SummaryException,
    StorageException,
)


# ---------------------------------------------------------------------------
# JSON error body helper
# ---------------------------------------------------------------------------

def _error_response(exc: ProcessingException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.http_status,
        content={
            "error": type(exc).__name__,
            "detail": exc.detail,
        },
    )


# ---------------------------------------------------------------------------
# FastAPI exception handler registration
# ---------------------------------------------------------------------------

def add_exception_handlers(app: FastAPI) -> None:
    """
    Register global exception handlers on *app*.

    Call this once in main.py after the FastAPI instance is created:

        add_exception_handlers(app)

    Handler resolution order (most-specific first):
        StorageException      → 503
        TranscriptionException → 422
        OCRException           → 422
        EmbeddingException     → 422
        SummaryException       → 422
        ProcessingException    → 500  (catch-all for unknown sub-types)
    """

    @app.exception_handler(StorageException)
    async def storage_exception_handler(
        request: Request, exc: StorageException
    ) -> JSONResponse:
        return _error_response(exc)

    @app.exception_handler(TranscriptionException)
    async def transcription_exception_handler(
        request: Request, exc: TranscriptionException
    ) -> JSONResponse:
        return _error_response(exc)

    @app.exception_handler(OCRException)
    async def ocr_exception_handler(
        request: Request, exc: OCRException
    ) -> JSONResponse:
        return _error_response(exc)

    @app.exception_handler(EmbeddingException)
    async def embedding_exception_handler(
        request: Request, exc: EmbeddingException
    ) -> JSONResponse:
        return _error_response(exc)

    @app.exception_handler(SummaryException)
    async def summary_exception_handler(
        request: Request, exc: SummaryException
    ) -> JSONResponse:
        return _error_response(exc)

    @app.exception_handler(ProcessingException)
    async def processing_exception_handler(
        request: Request, exc: ProcessingException
    ) -> JSONResponse:
        return _error_response(exc)
