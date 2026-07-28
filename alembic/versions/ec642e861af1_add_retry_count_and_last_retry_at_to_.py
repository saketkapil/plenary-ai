"""add_retry_count_and_last_retry_at_to_meetings

Revision ID: ec642e861af1
Revises: b1c2d3e4f5a6
Create Date: 2026-07-28 12:20:19.941003

Phase 2 Module 5 — Retry & Failure Infrastructure.

Adds two columns to the meetings table:
  - retry_count   INTEGER NOT NULL DEFAULT 0
      Incremented each time a user triggers POST /meetings/{id}/retry.
      Does NOT count Celery's automatic internal retries.
  - last_retry_at TIMESTAMPTZ
      Timestamp of the most recent manual retry request.

Both columns use IF NOT EXISTS guards so the migration is safe to run
against a database that already has the columns (e.g. after a rollback
that didn't clean up properly, or in a fresh environment created by
Base.metadata.create_all).
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic
revision: str = "ec642e861af1"
down_revision: Union[str, Sequence[str], None] = "b1c2d3e4f5a6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Use raw DDL with IF NOT EXISTS so the migration is idempotent.
    op.execute(
        """
        ALTER TABLE meetings
          ADD COLUMN IF NOT EXISTS retry_count   INTEGER NOT NULL DEFAULT 0,
          ADD COLUMN IF NOT EXISTS last_retry_at TIMESTAMPTZ
        """
    )


def downgrade() -> None:
    op.execute(
        """
        ALTER TABLE meetings
          DROP COLUMN IF EXISTS last_retry_at,
          DROP COLUMN IF EXISTS retry_count
        """
    )
