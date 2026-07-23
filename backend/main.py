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

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.database.database import Base, engine

# Importing the model modules ensures their classes are registered on
# Base's metadata before create_all() runs. (Unused import, but required.)
from backend.models import user, meeting  # noqa: F401

from backend.routes import auth as auth_routes
from backend.routes import meeting as meeting_routes

# Create all tables that don't exist yet.
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Plenary AI",
    description="AI-Powered Meeting Intelligence Platform - Backend API",
    version="0.1.0",
)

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


@app.get("/")
def root():
    return {"message": "Plenary AI backend is running"}
