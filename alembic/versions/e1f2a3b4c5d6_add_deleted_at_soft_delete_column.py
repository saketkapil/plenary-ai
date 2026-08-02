"""add_deleted_at_soft_delete_column

Revision ID: e1f2a3b4c5d6
Revises: d9b307f370c1
Create Date: 2026-08-02 00:00:00.000000

FDB-10 — Soft-delete foundation: add deleted_at column to all entity tables.

Context
-------
Adds a nullable TIMESTAMPTZ `deleted_at` column to every entity table so
that soft-delete semantics are possible in a future phase.

Tables affected:
  meetings, transcripts, ocr_results, meeting_chunks, summaries,
  action_items, key_decisions, meeting_questions, processing_logs

IMPORTANT — COLUMN ONLY, NO FILTERING LOGIC WIRED YET
-------------------------------------------------------
This migration ONLY adds the physical column.  It does NOT:
  - Add WHERE deleted_at IS NULL filters to any query
  - Change any existing hard-delete (db.delete / DELETE FROM) behaviour
  - Modify any cascade relationship
  - Break any existing SELECT — the column is nullable with no default,
    so all existing rows will have deleted_at = NULL, which means
    "not deleted" once filtering is implemented in a future phase.

Wiring up actual soft-delete query filtering is a deliberate follow-up
(see documentation.md § FDB-10 proposal) that requires:
  1. Reviewing every delete call site (routes/meeting.py delete_meeting,
     any cascade DELETE via ORM, direct SQL in tasks.py, etc.)
  2. Confirming interaction with ON DELETE CASCADE FK constraints added
     by migration b7c8d9e0f1a2 — soft-deletes and DB-level cascades are
     mutually exclusive choices; that decision must be made explicitly.
  3. Updating Pydantic response schemas to expose deleted_at if needed.

All ADD COLUMN calls use IF NOT EXISTS so this migration is safe to
re-run (idempotent).  No existing data is modified.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'e1f2a3b4c5d6'
down_revision: Union[str, Sequence[str], None] = 'd9b307f370c1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# All entity tables that need a soft-delete column.
# Note: users table is intentionally excluded — user deletion semantics
# involve account deactivation, not the same lifecycle as meeting content.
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
    """Add deleted_at TIMESTAMPTZ NULL column to all entity tables."""
    for table in _ENTITY_TABLES:
        op.execute(f"""
            ALTER TABLE {table}
              ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL
        """)


def downgrade() -> None:
    """Remove deleted_at column from all entity tables."""
    for table in _ENTITY_TABLES:
        op.execute(f"""
            ALTER TABLE {table}
              DROP COLUMN IF EXISTS deleted_at
        """)
