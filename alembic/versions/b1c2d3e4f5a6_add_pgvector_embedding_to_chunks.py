"""Add pgvector embedding column to meeting_chunks

Revision ID: b1c2d3e4f5a6
Revises: a1b2c3d4e5f6
Create Date: 2026-07-27 00:00:00.000000

Phase 3 Module 5 — Vector Store foundation.

Changes
-------
1. Enable the pgvector extension (idempotent — no-op if already installed).
2. Add the `embedding` column (vector(384)) to meeting_chunks.
   - 384 dimensions matches all-MiniLM-L6-v2 (the default model).
   - The column is nullable so existing rows are not broken.
3. Create an IVFFlat cosine-distance index for fast approximate search.
   - lists=100 is a reasonable default for up to ~1M rows; tune for scale.
   - The index is only useful after rows have been inserted, so it is
     created with CREATE INDEX IF NOT EXISTS (safe to re-run).

Downgrade removes the index and the column, then drops the extension.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "b1c2d3e4f5a6"
down_revision: Union[str, Sequence[str], None] = "a1b2c3d4e5f6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on:    Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Enable pgvector extension
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")

    # 2. Add embedding column — nullable vector(384)
    op.execute(
        "ALTER TABLE meeting_chunks "
        "ADD COLUMN IF NOT EXISTS embedding vector(384)"
    )

    # 3. IVFFlat index for cosine similarity search
    #    Wrap in a raw execute so Alembic doesn't try to render the
    #    pgvector operator class through its DDL layer.
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_meeting_chunks_embedding_ivfflat "
        "ON meeting_chunks "
        "USING ivfflat (embedding vector_cosine_ops) "
        "WITH (lists = 100)"
    )


def downgrade() -> None:
    op.execute(
        "DROP INDEX IF EXISTS ix_meeting_chunks_embedding_ivfflat"
    )
    op.execute(
        "ALTER TABLE meeting_chunks DROP COLUMN IF EXISTS embedding"
    )
    op.execute("DROP EXTENSION IF EXISTS vector")
