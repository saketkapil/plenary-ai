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

from fastapi import FastAPI, HTTPException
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

# Create all tables that don't exist yet.

app = FastAPI(
    title="Plenary AI",
    description="AI-Powered Meeting Intelligence Platform - Backend API",
    version="0.2.0",
)

# Register domain exception handlers (PlenaryException subclasses → JSON)
register_exception_handlers(app)

# Allow the React dev server to call this API from the browser.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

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
