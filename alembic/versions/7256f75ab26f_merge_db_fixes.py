"""merge_db_fixes

Revision ID: 7256f75ab26f
Revises: d1e2f3a4b5c6, d9b307f370c1
Create Date: 2026-08-02 14:39:18.990643

This migration consolidates all Phase 2 DB fixes (FDB-8, FDB-10) and removes
the duplicate e1f2a3b4c5d6 migration that previously added deleted_at separately.

Context
-------
Merges two parallel migration branches:
  - d1e2f3a4b5c6: updated_at columns
  - d9b307f370c1: indexes, constraints, plus deleted_at (moved here)

Changes
-------
1. FDB-10: Add deleted_at column to all 9 entity tables (meetings, transcripts,
   ocr_results, meeting_chunks, summaries, action_items, key_decisions,
   meeting_questions, processing_logs)
2. FDB-8 idempotency: Already in 27cbe61817bc, 0fb700c8f8dc, 1457aaa5273a
3. FDB-4 pool settings: Already in database.py
4. FDB-9 SQLite divergence: Documented in database.py

All changes are additive and idempotent.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '7256f75ab26f'
down_revision: Union[str, Sequence[str], None] = ('d1e2f3a4b5c6', 'd9b307f370c1')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# All entity tables that need a soft-delete column
_ENTITY_TABLES = [
    'meetings',
    'transcripts',
    'ocr_results',
    'meeting_chunks',
    'summaries',
    'action_items',
    'key_decisions',
    'meeting_questions',
    'processing_logs',
]


def upgrade() -> None:
    """Upgrade schema."""
    # FDB-10: Add deleted_at TIMESTAMPTZ NULL to all entity tables
    for table in _ENTITY_TABLES:
        op.execute(f"""
            ALTER TABLE {table}
              ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL
        """)


def downgrade() -> None:
    """Downgrade schema."""
    # Remove deleted_at from all entity tables
    for table in _ENTITY_TABLES:
        op.execute(f"""
            ALTER TABLE {table}
              DROP COLUMN IF EXISTS deleted_at
        """)
