"""add upload fields to meetings

Revision ID: 27cbe61817bc
Revises: 0acc6915e044
Create Date: 2026-07-23 16:17:24.515430

FDB-8 (2026-08-02): Made fully idempotent.
  - Replaced op.add_column() calls with raw DDL using ADD COLUMN IF NOT EXISTS.
  This allows the migration to be re-run safely against a DB that already has
  these columns (e.g. after a partial run, rollback, or shadow-DB reset).
  The columns added and their types/defaults are unchanged.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '27cbe61817bc'
down_revision: Union[str, Sequence[str], None] = '0acc6915e044'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema — idempotent (ADD COLUMN IF NOT EXISTS on all columns)."""
    op.execute("""
        ALTER TABLE meetings
          ADD COLUMN IF NOT EXISTS file_key   VARCHAR(1024),
          ADD COLUMN IF NOT EXISTS file_size  INTEGER,
          ADD COLUMN IF NOT EXISTS mime_type  VARCHAR(100),
          ADD COLUMN IF NOT EXISTS status     VARCHAR(50) NOT NULL DEFAULT 'pending',
          ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now()
    """)


def downgrade() -> None:
    """Downgrade schema."""
    op.execute("""
        ALTER TABLE meetings
          DROP COLUMN IF EXISTS updated_at,
          DROP COLUMN IF EXISTS status,
          DROP COLUMN IF EXISTS mime_type,
          DROP COLUMN IF EXISTS file_size,
          DROP COLUMN IF EXISTS file_key
    """)
