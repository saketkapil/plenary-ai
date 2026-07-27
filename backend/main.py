"""
main.py

Application entry point. This is what you run to start the server:
    uvicorn backend.main:app --reload

Responsibilities:
- Create the FastAPI app instance
- Create DB tables on startup
- Enable CORS so the React frontend (different port) can call this API
- Register all routers so their endpoints show up in Swagger (/docs)
"""

import logging
import logging.config
import time

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from backend.database.database import Base, engine
from backend.services import storage_service

# Importing the model modules ensures their classes are registered on
# Base's metadata before create_all() runs. (Unused import, but required.)
from backend.models import user, meeting  # noqa: F401

from backend.routes import auth as auth_routes
from backend.routes import meeting as meeting_routes
from backend.routes import chat as chat_routes
from backend.core.exceptions import register_exception_handlers

# ------------------------------------------------------------------
# Logging — configure BEFORE the app is created so every logger
# (including uvicorn.access) writes to the console from the start.
# ------------------------------------------------------------------
LOGGING_CONFIG = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "default": {
            "format": "%(levelname)s:     %(name)s - %(message)s",
        },
        "access": {
            "format": '%(levelname)s:     %(name)s - "%(message)s"',
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "default",
            "stream": "ext://sys.stdout",
        },
    },
    "loggers": {
        # Application loggers
        "backend": {
            "handlers": ["console"],
            "level": "INFO",
            "propagate": False,
        },
        # Uvicorn loggers — keep them active and streaming to stdout
        "uvicorn": {
            "handlers": ["console"],
            "level": "INFO",
            "propagate": False,
        },
        "uvicorn.error": {
            "handlers": ["console"],
            "level": "INFO",
            "propagate": False,
        },
        "uvicorn.access": {
            "handlers": ["console"],
            "level": "INFO",
            "propagate": False,
        },
    },
    "root": {
        "handlers": ["console"],
        "level": "INFO",
    },
}

logging.config.dictConfig(LOGGING_CONFIG)
logger = logging.getLogger(__name__)

# ------------------------------------------------------------------
# Database
# ------------------------------------------------------------------
Base.metadata.create_all(bind=engine)

# ------------------------------------------------------------------
# App
# ------------------------------------------------------------------
app = FastAPI(
    title="Plenary AI",
    description="AI-Powered Meeting Intelligence Platform - Backend API",
    version="0.2.0",
)

# Register domain exception handlers (PlenaryException subclasses → JSON)
register_exception_handlers(app)

# ------------------------------------------------------------------
# CORS — include all local origins so Swagger UI can make requests
# ------------------------------------------------------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:5173",
        "http://127.0.0.1:8000",   # Swagger UI same-origin requests
        "http://localhost:8000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ------------------------------------------------------------------
# Request logging middleware — prints every request/response to stdout
# ------------------------------------------------------------------
@app.middleware("http")
async def log_requests(request: Request, call_next):
    start = time.perf_counter()
    logger.info("REQUEST  → %s %s", request.method, request.url.path)
    response = await call_next(request)
    ms = (time.perf_counter() - start) * 1000
    logger.info(
        "RESPONSE ← %s %s  %d  (%.1fms)",
        request.method, request.url.path, response.status_code, ms,
    )
    return response

# ------------------------------------------------------------------
# Routers
# ------------------------------------------------------------------
app.include_router(auth_routes.router)
app.include_router(meeting_routes.router)
app.include_router(chat_routes.router)


@app.get("/")
def root():
    return {"message": "Plenary AI backend is running"}


@app.get("/files/{object_key:path}")
def serve_local_file(object_key: str):
    local_path = storage_service.get_local_file_path(object_key)
    if not local_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(local_path, media_type="application/octet-stream", filename=local_path.name)

