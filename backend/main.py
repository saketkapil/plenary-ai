"""
main.py

Application entry point. This is what you run to start the server:
    uvicorn backend.main:app --reload

Responsibilities:
- Create the FastAPI app instance
- Create DB tables on startup (fine for this project; a production app
  would use Alembic migrations instead)
- Enable CORS so the React frontend (different port) can call this API
- Register all routers so their endpoints show up in Swagger (/docs)
"""

# Must be first — registers warning filters before pyannote/torch import.
import backend.warnings_config  # noqa: F401

import logging
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from backend.database.database import Base, engine, _is_sqlite
from backend.services import storage_service

# Importing the model package registers every ORM table on Base.metadata
# before the startup hook creates missing tables.
from backend import models  # noqa: F401

# Import routes AFTER models so that Base.metadata is populated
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
from backend.core.exceptions import add_exception_handlers
from backend.database.database import get_db

logger = logging.getLogger(__name__)

app = FastAPI(
    title="Plenary AI",
    description="AI-Powered Meeting Intelligence Platform - Backend API",
    version="0.1.0",
    swagger_ui_parameters={"persistAuthorization": True},
)

# Create DB tables on startup (SQLite for local dev)
Base.metadata.create_all(bind=engine)

# Register global exception handlers for the Phase 2 processing hierarchy.
add_exception_handlers(app)

# Allow the React dev server to call this API from the browser.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Unprefixed routes (backward-compat: existing tests + frontend clients) ──
# IMPORTANT: search_routes MUST come before meeting_routes so that literal
# paths like /meetings/filter and /meetings/search are matched before the
# wildcard /meetings/{meeting_id} in meeting_routes catches them.
app.include_router(search_routes.router)
app.include_router(auth_routes.router)
app.include_router(meeting_routes.router)
app.include_router(processing_routes.router)
app.include_router(websocket_routes.router)
app.include_router(sse_routes.router)
app.include_router(analytics_routes.router)
app.include_router(config_routes.router)
app.include_router(admin_routes.router)
app.include_router(intelligence_routes.router)

# ── /api/v1 prefixed routes (Phase 5 Module 8 — API versioning) ─────────────
# search_routes first here too, for the same reason.
app.include_router(search_routes.router, prefix="/api/v1")
app.include_router(auth_routes.router, prefix="/api/v1")
app.include_router(meeting_routes.router, prefix="/api/v1")
app.include_router(processing_routes.router, prefix="/api/v1")
app.include_router(websocket_routes.router, prefix="/api/v1")
app.include_router(sse_routes.router, prefix="/api/v1")
app.include_router(admin_routes.router, prefix="/api/v1")
app.include_router(analytics_routes.router, prefix="/api/v1")
app.include_router(config_routes.router, prefix="/api/v1")
app.include_router(monitoring_routes.router, prefix="/api/v1")
app.include_router(intelligence_routes.router, prefix="/api/v1")

# Override get_db for SQLite to use sync sessions instead of async
# The database.py creates AsyncSessionLocal but FastAPI routes still try to use
# it even for SQLite — this override ensures sync sessions are used for SQLite.
if _is_sqlite:
    from sqlalchemy.orm import Session
    async def sqlite_get_db():
        db = Session(engine)
        try:
            yield db
        finally:
            db.close()
    app.dependency_overrides[get_db] = sqlite_get_db

# Override get_db for SQLite to use sync sessions instead of async
# The database.py creates AsyncSessionLocal but FastAPI routes still try to use
# it even for SQLite — this override ensures sync sessions are used for SQLite.
if _is_sqlite:
    from sqlalchemy.orm import Session
    async def sqlite_get_db():
        db = Session(engine)
        try:
            yield db
        finally:
            db.close()
    app.dependency_overrides[get_db] = sqlite_get_db

# Override get_db for SQLite to use sync sessions instead of async
# The database.py creates AsyncSessionLocal but FastAPI routes still try to use
# it even for SQLite — this override ensures sync sessions are used for SQLite.
if _is_sqlite:
    from sqlalchemy.orm import Session
    async def sqlite_get_db():
        db = Session(engine)
        try:
            yield db
        finally:
            db.close()
    app.dependency_overrides[get_db] = sqlite_get_db


@app.get("/")
def root():
    return {"message": "Plenary AI backend is running"}


@app.get("/files/{object_key:path}")
def serve_local_file(object_key: str):
    local_path = storage_service.get_local_file_path(object_key)
    if not local_path.exists():
        raise HTTPException(status_code=404, detail="File not found")

    return FileResponse(
        local_path, media_type="application/octet-stream", filename=local_path.name
    )
