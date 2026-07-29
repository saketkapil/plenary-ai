"""add_phase4_schema_fixes

Revision ID: 94519013559a
Revises: ec642e861af1
Create Date: 2026-07-29 20:21:52.909744

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '94519013559a'
down_revision: Union[str, Sequence[str], None] = 'ec642e861af1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # Use raw DDL with IF NOT EXISTS so this migration is safe to re-run
    # on environments where some columns were already added manually.
    op.execute("""
        ALTER TABLE meetings
          ADD COLUMN IF NOT EXISTS language           VARCHAR(10),
          ADD COLUMN IF NOT EXISTS duration           FLOAT,
          ADD COLUMN IF NOT EXISTS raw_transcript     TEXT,
          ADD COLUMN IF NOT EXISTS transcript         TEXT,
          ADD COLUMN IF NOT EXISTS speaker_transcript TEXT
    """)
    op.execute("""
        ALTER TABLE ocr_results
          ADD COLUMN IF NOT EXISTS engine_used          VARCHAR(50),
          ADD COLUMN IF NOT EXISTS total_frames_sampled INTEGER,
          ADD COLUMN IF NOT EXISTS frames_with_text     INTEGER
    """)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('ocr_results', 'frames_with_text')
    op.drop_column('ocr_results', 'total_frames_sampled')
    op.drop_column('ocr_results', 'engine_used')
    op.drop_column('meetings', 'speaker_transcript')
    op.drop_column('meetings', 'transcript')
    op.drop_column('meetings', 'raw_transcript')
    op.drop_column('meetings', 'duration')
    op.drop_column('meetings', 'language')
