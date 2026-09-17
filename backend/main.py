"""
main.py

Application entry point. This is what you run to start the server:
    uvicorn backend.main:app --reload

Responsibilities:
- Create the FastAPI app instance
- Enable CORS so the React frontend (different port) can call this API
- Register all routers so their endpoints show up in Swagger (/docs)
"""

# Must be first — registers warning filters before pyannote/torch import.
import backend.warnings_config  # noqa: F401

import logging
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from backend.database.database import Base, engine, sync_engine, _is_sqlite
from backend.services import storage_service

# Importing the model package registers every ORM table on Base.metadata
# before the startup hook creates missing tables.
from backend import models  # noqa: F401

# Import routes AFTER models so that Base.metadata is populated.
from backend.routes import auth as auth_routes
from backend.routes import meeting as meeting_routes
from backend.routes import processing as processing_routes
from backend.routes import websocket as websocket_routes
from backend.routes import sse as sse_routes
from backend.routes import admin as admin_routes
from backend.routes import search as search_routes
from backend.routes import analytics as analytics_routes
from backend.routes import config as config_routes
from backend.routes import monitoring as monitoring_routes
from backend.routes import intelligence as intelligence_routes
from backend.routes import chat as chat_routes
from backend.routes import assistant as assistant_routes
from backend.core.exceptions import add_exception_handlers

logger = logging.getLogger(__name__)

app = FastAPI(
    title="Plenary AI",
    description="AI-Powered Meeting Intelligence Platform - Backend API",
    version="0.1.0",
    swagger_ui_parameters={"persistAuthorization": True},
)

# For SQLite (local dev) create tables synchronously on startup.
# For PostgreSQL this is handled by Alembic migrations.
if _is_sqlite:
    Base.metadata.create_all(bind=sync_engine)
# Create DB tables on startup
# Register a startup event handler to initialize tables asynchronously
@app.on_event("startup")
async def create_tables():
    """Create all tables on startup."""

    # SQLite tables are already created above using sync_engine.
    if _is_sqlite:
        return

    # PostgreSQL
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

# Register global exception handlers.
add_exception_handlers(app)

# Allow the React dev server to call this API from the browser.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:5173",
        "https://plenary-ai.vercel.app",
    ],
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Unprefixed routes ────────────────────────────────────────────────────────
# IMPORTANT: search_routes and processing_routes MUST come before meeting_routes
# so literal paths like /meetings/filter and /meetings/worker-status are matched
# before the wildcard /meetings/{meeting_id}.
app.include_router(search_routes.router)
app.include_router(processing_routes.router)
app.include_router(auth_routes.router)
app.include_router(meeting_routes.router)
app.include_router(websocket_routes.router)
app.include_router(sse_routes.router)
app.include_router(analytics_routes.router)
app.include_router(config_routes.router)
app.include_router(admin_routes.router)
app.include_router(intelligence_routes.router)
app.include_router(chat_routes.router)
app.include_router(assistant_routes.router)

# ── /api/v1 prefixed routes ──────────────────────────────────────────────────
app.include_router(search_routes.router, prefix="/api/v1")
app.include_router(processing_routes.router, prefix="/api/v1")
app.include_router(auth_routes.router, prefix="/api/v1")
app.include_router(meeting_routes.router, prefix="/api/v1")
app.include_router(websocket_routes.router, prefix="/api/v1")
app.include_router(sse_routes.router, prefix="/api/v1")
app.include_router(chat_routes.router, prefix="/api/v1")
app.include_router(assistant_routes.router, prefix="/api/v1")
app.include_router(admin_routes.router, prefix="/api/v1")
app.include_router(analytics_routes.router, prefix="/api/v1")
app.include_router(config_routes.router, prefix="/api/v1")
app.include_router(monitoring_routes.router, prefix="/api/v1")
app.include_router(intelligence_routes.router, prefix="/api/v1")


@app.get("/")
@app.get("/health")
@app.get("/api/v1/health")
def health_check():
    """Ultra-lightweight ping endpoint for pre-warming and uptime healthchecks."""
    return {"status": "ok", "message": "Plenary AI backend is running"}


@app.get("/files/{object_key:path}")
def serve_local_file(object_key: str):
    local_path = storage_service.get_local_file_path(object_key)
    if not local_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(
        local_path, media_type="application/octet-stream", filename=local_path.name
    )