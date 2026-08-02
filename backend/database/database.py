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
# SQLite URLs are left as-is (used in tests — no async driver needed)
if DATABASE_URL.startswith("postgresql://"):
    ASYNC_DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://", 1)
elif DATABASE_URL.startswith("postgres://"):
    ASYNC_DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+asyncpg://", 1)
else:
    ASYNC_DATABASE_URL = DATABASE_URL

# ---------------------------------------------------------
# STEP 2: Create the Async SQLAlchemy Engine (for FastAPI routes)
# ---------------------------------------------------------
# For SQLite (test environments) we fall back to a sync engine wrapped
# as a no-op so imports don't fail. Async routes use the sync path via
# the test's dependency override.
_is_sqlite = DATABASE_URL.startswith("sqlite")

# FDB-9 — SQLite / Postgres test-production parity gap (documented 2026-08-02)
# ─────────────────────────────────────────────────────────────────────────────
# When DATABASE_URL=sqlite:///... (test environments), several behaviours diverge
# from production Postgres in ways that can mask real bugs:
#
#  1. DRIVER: SQLite uses the stdlib 'sqlite3' driver (sync, no connection pool).
#     Production uses asyncpg (async) + psycopg2 (sync/Celery).  Async SQLAlchemy
#     features (AsyncSession.execute, db.stream(), etc.) are never exercised.
#
#  2. PGVECTOR: SQLite has no vector(384) type.  MeetingChunk.embedding is declared
#     as Vector(384) in the ORM model.  Under SQLite the column silently maps to
#     a BLOB — vector similarity queries (cosine distance with <=>  operator) will
#     simply fail or return wrong results if ever called in tests.
#
#  3. JSONB: SQLite maps JSONB columns to TEXT.  JSON operators (@>, ->>) and
#     GIN indexes do not exist.  Tests that insert JSONB data will succeed but
#     postgres-specific query patterns would not be tested.
#
#  4. TIMESTAMPTZ: SQLite stores all datetimes as naive UTC TEXT.  Timezone-aware
#     datetime objects (server_default=func.now()) behave differently — SQLite
#     does not enforce tz-awareness, so tests that assert on timezone offsets
#     may pass under SQLite but fail on Postgres.
#
#  5. CONSTRAINTS: CHECK constraints (e.g. chk_chunk_index_non_negative from
#     migration d9b307f370c1) are parsed but NOT enforced by SQLite by default.
#     Constraint-violation tests would give false passes.
#
#  6. SEQUENCES / SERIAL: Auto-increment IDs behave differently — SQLite uses
#     ROWID; Postgres uses SERIAL/SEQUENCE.  Edge cases around ID reuse after
#     DELETE behave differently.
#
#  7. ON DELETE CASCADE: SQLite only enforces FK constraints if PRAGMA
#     foreign_keys=ON is set per connection.  The current code does NOT set
#     this pragma, meaning cascade-delete tests may silently pass on SQLite
#     while leaving orphan rows in Postgres.
#
# Recommended remediation (tracked as FDB-9):
#   Replace SQLite in tests with a Postgres test database (options below,
#   ranked by preference):
#     a) pytest-postgresql (starts an isolated Postgres process per test session)
#     b) Docker Compose test service (postgres:16-alpine + pgvector extension)
#     c) A dedicated Supabase project used only for CI (branch DBs are ideal)
#   Once switched, remove the _is_sqlite branches throughout this file and
#   in tasks.py (line ~270: `if _db_url.startswith("sqlite"): _provider = "mock"`).
#
# Current risk: Any test passing under SQLite that exercises vector search,
# JSONB queries, CHECK constraints, or FK cascade behaviour should be treated
# as UNVERIFIED against production behaviour until the test DB is switched.
# ─────────────────────────────────────────────────────────────────────────────

if _is_sqlite:
    # Tests override get_db() via app.dependency_overrides, so the async
    # engine is never actually used. Create a minimal sync engine instead.
    engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
    # Wrap as a fake async engine placeholder so code that does
    # `from database import engine` doesn't crash.
    _async_engine = None
else:
    # FDB-4: Explicit pool settings sized for Supabase's connection limits.
    #
    # Supabase connection limits (as of 2026):
    #   - Direct Postgres connection:  ~60–100 connections depending on plan
    #     (Free: 60, Pro: 100, Team/Enterprise: higher — check Supabase dashboard
    #      → Database → Connection Pooling for your project's exact cap).
    #   - Supabase Pooler (Supavisor, transaction mode): scales to thousands,
    #     but each "connection" is a short-lived transaction slot.
    #
    # If DATABASE_URL points to the Supabase Pooler (port 6543, transaction mode):
    #   - SQLAlchemy's own pool adds little value on top — the pooler already
    #     manages connections. pool_size=5, max_overflow=10 is a safe starting
    #     point that keeps the SQLAlchemy pool thin while pgbouncer/Supavisor
    #     handles the real pooling.
    #   - NullPool is sometimes recommended for transaction-mode pgbouncer, but
    #     it eliminates connection reuse entirely — avoid unless you see
    #     "prepared statement already exists" errors (a pgbouncer-specific quirk).
    #
    # If DATABASE_URL points to a direct Postgres connection (port 5432):
    #   - pool_size + max_overflow must stay well under the plan's connection cap.
    #   - With 2 FastAPI workers × (pool_size=5 + max_overflow=10) = 30 conns max.
    #     Adjust pool_size down if running more workers or on the Free plan (60 cap).
    #
    # pool_recycle=1800: recycle connections every 30 min to avoid hitting
    #   Supabase's idle connection timeout (~1 hour by default).
    # pool_timeout=30: raise QueuePool timeout after 30 s instead of blocking forever.
    engine = create_async_engine(
        ASYNC_DATABASE_URL,
        pool_pre_ping=True,  # verify connection liveness before checkout
        echo=False,
        pool_size=5,         # base connections kept open per worker process
        max_overflow=10,     # extra connections allowed above pool_size
        pool_timeout=30,     # seconds to wait for a connection before raising
        pool_recycle=1800,   # recycle connections after 30 minutes
    )
    _async_engine = engine

# ---------------------------------------------------------
# STEP 2b: Create a Sync Engine (for Celery tasks & background workers)
# ---------------------------------------------------------
# Celery tasks and WebSocket helpers run outside the async event loop,
# so they need a plain synchronous engine. This does NOT block FastAPI
# because it is only used in worker processes / threads.
#
# FDB-4: Same conservative pool settings as the async engine.
# Celery workers are typically long-lived processes, so connection reuse
# is worth having here too.  The same Supabase connection-cap notes above
# apply: each Celery worker process will hold up to pool_size + max_overflow
# connections, so account for the number of concurrent workers when sizing.
if _is_sqlite:
    # SQLite does not support connection pool arguments (pool_size,
    # max_overflow, etc.) — it uses SingletonThreadPool which has no
    # configurable pool. Use a minimal engine for test environments.
    sync_engine = create_engine(
        DATABASE_URL,
        connect_args={"check_same_thread": False},
    )
else:
    # FDB-4: Explicit pool settings sized for Supabase's connection limits.
    sync_engine = create_engine(
        DATABASE_URL,
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=10,
        pool_timeout=30,
        pool_recycle=1800,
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
# ---------------------------------------------------------
# STEP 3: Create an AsyncSessionLocal factory
# ---------------------------------------------------------
if _is_sqlite:
    # Tests use sync sessions via dependency override — AsyncSessionLocal
    # is defined but will never be called in the test environment.
    AsyncSessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=engine,
    )
else:
    AsyncSessionLocal = sessionmaker(
        engine,
        class_=AsyncSession,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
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
    FastAPI async dependency that provides a database session to path operations.

    For PostgreSQL (production): yields an AsyncSession.
    For SQLite (tests): tests override this via app.dependency_overrides,
    so this function is never called in the test environment.
    """
    if _is_sqlite:
        # Sync fallback for environments where async driver isn't available.
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()
    else:
        async with AsyncSessionLocal() as db:
            try:
                yield db
            finally:
                await db.close()


def get_db_sync():
    """Sync dependency for Celery tasks and other sync contexts."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


async def db_execute(db, stmt):
    """
    Execute a SQLAlchemy statement against either an AsyncSession or a
    sync Session. Centralises the async/sync branch so routes and
    dependencies don't need to repeat the isinstance check.

    Usage:
        result = await db_execute(db, select(User).where(User.id == uid))
        user = result.scalars().first()
    """
    if isinstance(db, AsyncSession):
        return await db.execute(stmt)
    return db.execute(stmt)


async def db_commit(db) -> None:
    """Commit on either AsyncSession or sync Session."""
    if isinstance(db, AsyncSession):
        await db.commit()
    else:
        db.commit()


async def db_refresh(db, obj) -> None:
    """Refresh an ORM object on either AsyncSession or sync Session."""
    if isinstance(db, AsyncSession):
        await db.refresh(obj)
    else:
        db.refresh(obj)
