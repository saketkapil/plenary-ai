"""add_missing_indexes_and_constraints

Revision ID: d9b307f370c1
Revises: d1e2f3a4b5c6
Create Date: 2026-08-02 14:37:41.046655

Changes
-------
1. DB-15: Add index on meetings.uploaded_by for user-filtered queries
2. DB-16: Add composite indexes for common query patterns on child tables
3. DB-18: Add CHECK constraint on meeting_chunks.chunk_index >= 0

All changes are additive and idempotent (IF NOT EXISTS) to allow re-running.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd9b307f370c1'
down_revision: Union[str, Sequence[str], None] = 'd1e2f3a4b5c6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # DB-15: Add index on uploaded_by for user-filtered queries
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_meetings_uploaded_by
        ON meetings(uploaded_by)
    """)

    # DB-16: Composite indexes for common query patterns
    # transcripts: filter by meeting_id, order by created_at
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_transcripts_meeting_id_created_at
        ON transcripts(meeting_id, created_at)
    """)

    # ocr_results: filter by meeting_id, order by frame_timestamp
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_ocr_results_meeting_id_frame_timestamp
        ON ocr_results(meeting_id, frame_timestamp)
    """)

    # meeting_chunks: filter by meeting_id, order by chunk_index
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_meeting_chunks_meeting_id_chunk_index
        ON meeting_chunks(meeting_id, chunk_index)
    """)

    # summaries: filter by meeting_id, order by generated_at
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_summaries_meeting_id_generated_at
        ON summaries(meeting_id, generated_at)
    """)

    # action_items: filter by meeting_id, order by created_at
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_action_items_meeting_id_created_at
        ON action_items(meeting_id, created_at)
    """)

    # key_decisions: filter by meeting_id, order by timestamp
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_key_decisions_meeting_id_timestamp
        ON key_decisions(meeting_id, timestamp)
    """)

    # meeting_questions: filter by meeting_id, order by created_at
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_meeting_questions_meeting_id_created_at
        ON meeting_questions(meeting_id, created_at)
    """)

    # processing_logs: filter by meeting_id, order by created_at
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_processing_logs_meeting_id_created_at
        ON processing_logs(meeting_id, created_at)
    """)

    # DB-18: Add CHECK constraint on chunk_index >= 0
    op.execute("""
        ALTER TABLE meeting_chunks
          ADD CONSTRAINT chk_chunk_index_non_negative
          CHECK (chunk_index >= 0)
    """)


def downgrade() -> None:
    """Downgrade schema."""
    # Remove composite indexes
    op.execute("DROP INDEX IF EXISTS ix_transcripts_meeting_id_created_at")
    op.execute("DROP INDEX IF EXISTS ix_ocr_results_meeting_id_frame_timestamp")
    op.execute("DROP INDEX IF EXISTS ix_meeting_chunks_meeting_id_chunk_index")
    op.execute("DROP INDEX IF EXISTS ix_summaries_meeting_id_generated_at")
    op.execute("DROP INDEX IF EXISTS ix_action_items_meeting_id_created_at")
    op.execute("DROP INDEX IF EXISTS ix_key_decisions_meeting_id_timestamp")
    op.execute("DROP INDEX IF EXISTS ix_meeting_questions_meeting_id_created_at")
    op.execute("DROP INDEX IF EXISTS ix_processing_logs_meeting_id_created_at")

    # Remove uploaded_by index
    op.execute("DROP INDEX IF EXISTS ix_meetings_uploaded_by")

    # Remove CHECK constraint
    op.execute("ALTER TABLE meeting_chunks DROP CONSTRAINT IF EXISTS chk_chunk_index_non_negative")
