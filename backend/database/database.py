"""
database.py

Purpose:
This file sets up the async connection between our FastAPI backend and PostgreSQL.
It creates 3 core building blocks that the ENTIRE project depends on:

1. engine        -> the actual async connection to PostgreSQL
2. AsyncSessionLocal -> a factory that creates a new async DB session per request
3. Base          -> the parent class that all our ORM models (User, Meeting, etc.) inherit from

Every other file (models, routes, services) will import from this file
instead of creating their own database connections. This keeps the DB
connection centralized and consistent across the whole app.

IMPORTANT: This uses async SQLAlchemy to prevent blocking the Uvicorn event loop.
All route handlers MUST:
1. Be declared as `async def`
2. Use `await` when calling DB operations
3. Use AsyncSession instead of Session
"""

import os
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker, Session, declarative_base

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

# Convert standard PostgreSQL URL to async PostgreSQL URL
# postgresql://... → postgresql+asyncpg://...
if DATABASE_URL.startswith("postgresql://"):
    ASYNC_DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://", 1)
elif DATABASE_URL.startswith("postgres://"):
    ASYNC_DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+asyncpg://", 1)
else:
    ASYNC_DATABASE_URL = DATABASE_URL

# ---------------------------------------------------------
# STEP 2: Create the Async SQLAlchemy Engine (for FastAPI routes)
# ---------------------------------------------------------
# The async engine manages async connection pool to PostgreSQL.
# `pool_pre_ping=True` checks that a connection is still alive before using it.
# `echo=False` means no SQL logging (set to True for debugging).
engine = create_async_engine(
    ASYNC_DATABASE_URL,
    pool_pre_ping=True,
    echo=False,
)

# ---------------------------------------------------------
# STEP 2b: Create a Sync Engine (for Celery tasks & background workers)
# ---------------------------------------------------------
# Celery tasks and WebSocket helpers run outside the async event loop,
# so they need a plain synchronous engine. This does NOT block FastAPI
# because it is only used in worker processes / threads.
sync_engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
)

# Sync session factory — used by Celery tasks, WebSocket helpers, and
# repositories that run in background threads (not the event loop).
SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=sync_engine,
)

# ---------------------------------------------------------
# STEP 3: Create an AsyncSessionLocal factory
# ---------------------------------------------------------
# AsyncSessionLocal is NOT a session itself — it's a factory that creates
# a new AsyncSession object whenever we call it.
# Each API request will get its own async session (see get_db() below),
# and that session will be closed once the request finishes.
AsyncSessionLocal = sessionmaker(
    engine,
    class_=AsyncSession,
    autocommit=False,  # we control commits manually (safer, explicit)
    autoflush=False,   # don't auto-flush pending changes before every query
    expire_on_commit=False,  # async sessions need this for safety
)

# ---------------------------------------------------------
# STEP 4: Create the Base class
# ---------------------------------------------------------
# All ORM models (User, Meeting, etc.) will inherit from this Base class.
# SQLAlchemy uses it to keep track of every table we define, so it can
# create them in PostgreSQL later (e.g. via Base.metadata.create_all()).
Base = declarative_base()


# ---------------------------------------------------------
# STEP 5: Async dependency function for FastAPI routes
# ---------------------------------------------------------
async def get_db():
    """
    FastAPI async dependency that provides an async database session to path operations.

    Usage in a route:
        @router.get("/meetings")
        async def list_meetings(db: AsyncSession = Depends(get_db)):
            meetings = await db.execute(select(Meeting))
            return meetings.scalars().all()

    This pattern guarantees that:
    - A fresh async session is created for each incoming request.
    - The session is always closed afterward, even if an error occurs.
    - The event loop is never blocked.
    """
    async with AsyncSessionLocal() as db:
        try:
            yield db
        finally:
            await db.close()


def get_db_sync():
    """
    Sync dependency for Celery tasks and other sync contexts.
    
    Use this when you need a session in a sync function (Celery worker, 
    WebSocket helper, etc.) that is NOT running in the Uvicorn event loop.
    
    Usage in Celery task or sync service:
        db = SessionLocal()
        try:
            user = db.query(User).first()
        finally:
            db.close()
    
    Or as a dependency in a non-async route (deprecated in FastAPI but valid):
        def get_user(db: Session = Depends(get_db_sync)):
            return db.query(User).first()
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
