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
    """Add processing lifecycle columns to meetings."""
    # Progress indicator: 0–100; never NULL, starts at 0.
    op.add_column(
        'meetings',
        sa.Column('progress', sa.Integer(), server_default='0', nullable=False),
    )

    # Populated only when status transitions to FAILED.
    op.add_column(
        'meetings',
        sa.Column('error_message', sa.Text(), nullable=True),
    )

    # Set by the worker when it picks up the job (PROCESSING state).
    op.add_column(
        'meetings',
        sa.Column('processing_started_at', sa.DateTime(timezone=True), nullable=True),
    )

    # Set when the pipeline reaches a terminal success state (SUMMARY_READY).
    op.add_column(
        'meetings',
        sa.Column('processing_completed_at', sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    """Remove the Phase 2.1 processing lifecycle columns."""
    op.drop_column('meetings', 'processing_completed_at')
    op.drop_column('meetings', 'processing_started_at')
    op.drop_column('meetings', 'error_message')
    op.drop_column('meetings', 'progress')
