"""
Custom Domain Exceptions + Exception Handlers.

Routes and services raise these instead of raising HTTPException directly,
so:
    - error semantics live in one place
    - services stay FastAPI-agnostic (they raise plain exceptions; only
      the handlers registered here translate them into HTTP responses)
    - every failure path returns a consistent JSON error shape

Register the handlers in your app entrypoint (main.py):

    from backend.core.exceptions import register_exception_handlers
    register_exception_handlers(app)
"""

from __future__ import annotations

import logging

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse

logger = logging.getLogger(__name__)


# --------------------------------------------------------------------------
# Exception classes
# --------------------------------------------------------------------------


class PlenaryException(Exception):
    """Base class for all Plenary AI domain exceptions."""

    status_code: int = status.HTTP_500_INTERNAL_SERVER_ERROR
    default_detail: str = "An unexpected error occurred."

    def __init__(self, detail: str | None = None) -> None:
        self.detail = detail or self.default_detail
        super().__init__(self.detail)


class MeetingNotFoundException(PlenaryException):
    status_code = status.HTTP_404_NOT_FOUND
    default_detail = "Meeting not found."


class ForbiddenException(PlenaryException):
    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "You do not have permission to perform this action."


class InvalidExtensionException(PlenaryException):
    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = "File extension is not supported."


class InvalidMimeTypeException(PlenaryException):
    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = "File MIME type is not supported."


class FileTooLargeException(PlenaryException):
    status_code = status.HTTP_413_REQUEST_ENTITY_TOO_LARGE
    default_detail = "File exceeds the maximum allowed size."


class StorageUploadException(PlenaryException):
    status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
    default_detail = "Failed to upload file to storage."


class StorageDeleteException(PlenaryException):
    status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
    default_detail = "Failed to delete file from storage."


class SignedUrlGenerationException(PlenaryException):
    status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
    default_detail = "Failed to generate a download URL."


class AudioExtractionException(PlenaryException):
    status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
    default_detail = "Failed to extract audio from the uploaded file."


# --------------------------------------------------------------------------
# Handler registration
# --------------------------------------------------------------------------


def register_exception_handlers(app: FastAPI) -> None:
    """
    Register a single handler for PlenaryException (and subclasses) plus a
    catch-all handler for anything unexpected, so no unhandled exception
    ever leaks a raw 500 traceback to the client.
    """

    @app.exception_handler(PlenaryException)
    async def plenary_exception_handler(request: Request, exc: PlenaryException) -> JSONResponse:
        logger.warning(
            "Handled exception path=%s type=%s detail=%s",
            request.url.path,
            type(exc).__name__,
            exc.detail,
        )
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        logger.error(
            "Unhandled exception path=%s type=%s error=%s",
            request.url.path,
            type(exc).__name__,
            exc,
            exc_info=True,
        )
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": "Internal server error."},
        )