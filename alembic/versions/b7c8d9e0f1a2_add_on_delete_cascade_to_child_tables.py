"""add_on_delete_cascade_to_child_tables

Revision ID: b7c8d9e0f1a2
Revises: 94519013559a
Create Date: 2026-07-30 15:24:31.845810

Context
-------
All child tables (transcripts, ocr_results, summaries, action_items,
key_decisions, meeting_questions, processing_logs) have FK constraints
to meetings without ON DELETE CASCADE. This means:

- DELETE FROM meetings WHERE id = ? at the DB level raises FK violation
- Orphaned rows may persist if cascade isn't handled at ORM level
- Celery workers or direct SQL operations may leave orphaned data

This migration adds ON DELETE CASCADE to all child table FKs.

Safe to run multiple times because ALTER TABLE ... DROP CONSTRAINT and
ADD CONSTRAINT use IF EXISTS guards.

After this migration:
- ORM delete (db.delete(meeting)) continues to work via cascade="all, delete-orphan"
- Direct DB delete also cascades properly at the FK level
- No data is changed, only FK constraint behavior

Child tables affected:
  transcripts, ocr_results, summaries, action_items, key_decisions,
  meeting_questions, processing_logs

Note: meeting_chunks already has ON DELETE CASCADE (no change needed).
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b7c8d9e0f1a2'
down_revision: Union[str, Sequence[str], None] = '94519013559a'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add ON DELETE CASCADE to all child table FKs."""
    # transcripts
    op.execute("""
        ALTER TABLE transcripts
          DROP CONSTRAINT IF EXISTS transcripts_meeting_id_fkey,
          ADD CONSTRAINT transcripts_meeting_id_fkey
            FOREIGN KEY (meeting_id) REFERENCES meetings(id)
            ON DELETE CASCADE
    """)

    # ocr_results
    op.execute("""
        ALTER TABLE ocr_results
          DROP CONSTRAINT IF EXISTS ocr_results_meeting_id_fkey,
          ADD CONSTRAINT ocr_results_meeting_id_fkey
            FOREIGN KEY (meeting_id) REFERENCES meetings(id)
            ON DELETE CASCADE
    """)

    # summaries
    op.execute("""
        ALTER TABLE summaries
          DROP CONSTRAINT IF EXISTS summaries_meeting_id_fkey,
          ADD CONSTRAINT summaries_meeting_id_fkey
            FOREIGN KEY (meeting_id) REFERENCES meetings(id)
            ON DELETE CASCADE
    """)

    # action_items
    op.execute("""
        ALTER TABLE action_items
          DROP CONSTRAINT IF EXISTS action_items_meeting_id_fkey,
          ADD CONSTRAINT action_items_meeting_id_fkey
            FOREIGN KEY (meeting_id) REFERENCES meetings(id)
            ON DELETE CASCADE
    """)

    # key_decisions
    op.execute("""
        ALTER TABLE key_decisions
          DROP CONSTRAINT IF EXISTS key_decisions_meeting_id_fkey,
          ADD CONSTRAINT key_decisions_meeting_id_fkey
            FOREIGN KEY (meeting_id) REFERENCES meetings(id)
            ON DELETE CASCADE
    """)

    # meeting_questions
    op.execute("""
        ALTER TABLE meeting_questions
          DROP CONSTRAINT IF EXISTS meeting_questions_meeting_id_fkey,
          ADD CONSTRAINT meeting_questions_meeting_id_fkey
            FOREIGN KEY (meeting_id) REFERENCES meetings(id)
            ON DELETE CASCADE
    """)

    # processing_logs
    op.execute("""
        ALTER TABLE processing_logs
          DROP CONSTRAINT IF EXISTS processing_logs_meeting_id_fkey,
          ADD CONSTRAINT processing_logs_meeting_id_fkey
            FOREIGN KEY (meeting_id) REFERENCES meetings(id)
            ON DELETE CASCADE
    """)


def downgrade() -> None:
    """Remove ON DELETE CASCADE from all child table FKs."""
    # transcripts
    op.execute("""
        ALTER TABLE transcripts
          DROP CONSTRAINT IF EXISTS transcripts_meeting_id_fkey,
          ADD CONSTRAINT transcripts_meeting_id_fkey
            FOREIGN KEY (meeting_id) REFERENCES meetings(id)
    """)

    # ocr_results
    op.execute("""
        ALTER TABLE ocr_results
          DROP CONSTRAINT IF EXISTS ocr_results_meeting_id_fkey,
          ADD CONSTRAINT ocr_results_meeting_id_fkey
            FOREIGN KEY (meeting_id) REFERENCES meetings(id)
    """)

    # summaries
    op.execute("""
        ALTER TABLE summaries
          DROP CONSTRAINT IF EXISTS summaries_meeting_id_fkey,
          ADD CONSTRAINT summaries_meeting_id_fkey
            FOREIGN KEY (meeting_id) REFERENCES meetings(id)
    """)

    # action_items
    op.execute("""
        ALTER TABLE action_items
          DROP CONSTRAINT IF EXISTS action_items_meeting_id_fkey,
          ADD CONSTRAINT action_items_meeting_id_fkey
            FOREIGN KEY (meeting_id) REFERENCES meetings(id)
    """)

    # key_decisions
    op.execute("""
        ALTER TABLE key_decisions
          DROP CONSTRAINT IF EXISTS key_decisions_meeting_id_fkey,
          ADD CONSTRAINT key_decisions_meeting_id_fkey
            FOREIGN KEY (meeting_id) REFERENCES meetings(id)
    """)

    # meeting_questions
    op.execute("""
        ALTER TABLE meeting_questions
          DROP CONSTRAINT IF EXISTS meeting_questions_meeting_id_fkey,
          ADD CONSTRAINT meeting_questions_meeting_id_fkey
            FOREIGN KEY (meeting_id) REFERENCES meetings(id)
    """)

    # processing_logs
    op.execute("""
        ALTER TABLE processing_logs
          DROP CONSTRAINT IF EXISTS processing_logs_meeting_id_fkey,
          ADD CONSTRAINT processing_logs_meeting_id_fkey
            FOREIGN KEY (meeting_id) REFERENCES meetings(id)
    """)
