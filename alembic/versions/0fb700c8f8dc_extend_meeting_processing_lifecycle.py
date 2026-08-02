"""extend meeting processing lifecycle

Revision ID: 0fb700c8f8dc
Revises: 27cbe61817bc
Create Date: 2026-07-24 19:57:00.743336

Changes in this revision
------------------------
Phase 2.1 only — adds four new columns to `meetings`.
No existing columns are modified or dropped.

New columns:
  progress                 INTEGER NOT NULL DEFAULT 0
  error_message            TEXT    NULL
  processing_started_at    TIMESTAMPTZ NULL
  processing_completed_at  TIMESTAMPTZ NULL

Stripped from autogenerate output (not Phase 2.1 scope):
  - ALTER COLUMN file_key   VARCHAR(500 → 1024)  — deferred
  - ALTER COLUMN file_size  BIGINT → Integer      — deferred
  - ALTER COLUMN status     VARCHAR(20 → 50)      — deferred
  - DROP COLUMN audio_key, duration, processing_stage,
                transcript_key, summary_key        — destructive / out of scope

FDB-8 (2026-08-02): Made fully idempotent.
  - Replaced op.add_column() calls with raw DDL using ADD COLUMN IF NOT EXISTS.
  This allows the migration to be re-run safely against a DB that already has
  these columns.  The columns added and their types/defaults are unchanged.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0fb700c8f8dc'
down_revision: Union[str, Sequence[str], None] = '27cbe61817bc'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add processing lifecycle columns to meetings — idempotent."""
    op.execute("""
        ALTER TABLE meetings
          ADD COLUMN IF NOT EXISTS progress                 INTEGER NOT NULL DEFAULT 0,
          ADD COLUMN IF NOT EXISTS error_message            TEXT,
          ADD COLUMN IF NOT EXISTS processing_started_at    TIMESTAMPTZ,
          ADD COLUMN IF NOT EXISTS processing_completed_at  TIMESTAMPTZ
    """)


def downgrade() -> None:
    """Remove the Phase 2.1 processing lifecycle columns."""
    op.execute("""
        ALTER TABLE meetings
          DROP COLUMN IF EXISTS processing_completed_at,
          DROP COLUMN IF EXISTS processing_started_at,
          DROP COLUMN IF EXISTS error_message,
          DROP COLUMN IF EXISTS progress
    """)
