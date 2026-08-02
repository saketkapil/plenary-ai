"""add_updated_at_to_child_tables

Revision ID: d1e2f3a4b5c6
Revises: bcc94030256f
Create Date: 2026-07-31 12:00:00.000000

Context
-------
Two fixes bundled in a single migration so they can run from the current
live DB stamp (bcc94030256f):

1. Add ocr_results TEXT column to meetings
   ----------------------------------------
   Migration 9909b71f8e18 declared this column but was never applied to
   the live DB (the DB was stamped directly at bcc94030256f via the
   merge path). The ORM model (meeting.py) declares it as a Column(Text)
   so it must exist in the DB.

2. Add updated_at to all 8 child tables
   --------------------------------------
   All child tables were missing updated_at. Without it there is no way
   to tell when a row was last written — required for audit trails and
   incremental reprocessing.

   Tables: transcripts, ocr_results, meeting_chunks, summaries,
           action_items, key_decisions, meeting_questions, processing_logs

All changes use IF NOT EXISTS / IF EXISTS guards so this migration is
safe to re-run.  No existing data is modified.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd1e2f3a4b5c6'
down_revision: Union[str, Sequence[str], None] = 'bcc94030256f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# The 8 child tables that need updated_at
_CHILD_TABLES = [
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
    # ------------------------------------------------------------------
    # 1. Add ocr_results TEXT column to meetings (Loophole 1)
    # ------------------------------------------------------------------
    op.execute("""
        ALTER TABLE meetings
          ADD COLUMN IF NOT EXISTS ocr_results TEXT
    """)

    # ------------------------------------------------------------------
    # 2. Add updated_at to all 8 child tables (Future Loophole B)
    # ------------------------------------------------------------------
    for table in _CHILD_TABLES:
        op.execute(f"""
            ALTER TABLE {table}
              ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ
                DEFAULT now()
        """)


def downgrade() -> None:
    # Remove updated_at from all 8 child tables
    for table in _CHILD_TABLES:
        op.execute(f"""
            ALTER TABLE {table}
              DROP COLUMN IF EXISTS updated_at
        """)

    # Remove ocr_results from meetings
    op.execute("""
        ALTER TABLE meetings
          DROP COLUMN IF EXISTS ocr_results
    """)
