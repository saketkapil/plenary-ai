"""
database.py

Purpose:
This file sets up the connection between our FastAPI backend and PostgreSQL.
It creates 3 core building blocks that the ENTIRE project depends on:

1. engine        -> the actual connection to PostgreSQL
2. SessionLocal   -> a factory that creates a new DB session per request
3. Base           -> the parent class that all our ORM models (User, Meeting, etc.) inherit from

Every other file (models, routes, services) will import from this file
instead of creating their own database connections. This keeps the DB
connection centralized and consistent across the whole app.
"""

import os
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

# ---------------------------------------------------------
# STEP 1: Load environment variables from the .env file
# ---------------------------------------------------------
# This reads the .env file in the project root and makes variables
# like DATABASE_URL available via os.getenv().
load_dotenv()

DATABASE_URL: str = os.getenv("DATABASE_URL", "")

if not DATABASE_URL:
    # Fail fast and loud if the .env is missing or misconfigured.
    # This prevents confusing errors later when SQLAlchemy tries to connect.
    raise ValueError(
        "DATABASE_URL is not set. Please create a .env file in the project "
        "root with a line like:\n"
        "DATABASE_URL=postgresql://username:password@localhost/plenary_ai"
    )

# ---------------------------------------------------------
# STEP 2: Create the SQLAlchemy Engine
# ---------------------------------------------------------
# The engine manages the actual low-level connection pool to PostgreSQL.
# `pool_pre_ping=True` checks that a connection is still alive before using
# it, which avoids random "connection closed" errors during development
# (e.g. after your laptop sleeps or Postgres restarts).
engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    # For SQLite: allow foreign keys and ensure check_same_thread=False for async safety
    connect_args={"check_same_thread": False} if "sqlite" in DATABASE_URL else {},
)

# ---------------------------------------------------------
# STEP 3: Create a SessionLocal factory
# ---------------------------------------------------------
# SessionLocal is NOT a session itself — it's a factory that creates
# a new Session object whenever we call SessionLocal().
# Each API request will get its own session (see get_db() below),
# and that session will be closed once the request finishes.
SessionLocal = sessionmaker(
    autocommit=False,  # we control commits manually (safer, explicit)
    autoflush=False,   # don't auto-flush pending changes before every query
    bind=engine,
)

# ---------------------------------------------------------
# STEP 4: Create the Base class
# ---------------------------------------------------------
# All ORM models (User, Meeting, etc.) will inherit from this Base class.
# SQLAlchemy uses it to keep track of every table we define, so it can
# create them in PostgreSQL later (e.g. via Base.metadata.create_all()).
Base = declarative_base()


# ---------------------------------------------------------
# STEP 5: Dependency function for FastAPI routes
# ---------------------------------------------------------
def get_db():
    """
    FastAPI dependency that provides a database session to path operations.

    Usage in a route:
        @router.get("/meetings")
        def list_meetings(db: Session = Depends(get_db)):
            ...

    This pattern guarantees that:
    - A fresh session is created for each incoming request.
    - The session is always closed afterward, even if an error occurs,
      thanks to the try/finally block.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
