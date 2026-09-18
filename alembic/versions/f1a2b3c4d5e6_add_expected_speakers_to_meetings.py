"""add_expected_speakers_to_meetings

Revision ID: f1a2b3c4d5e6
Revises: f0a1b2c3d4e5
Create Date: 2026-09-19 01:29:00.000000

Adds an optional user-supplied speaker count hint to the meetings table.
When provided, this value is passed to the Pyannote diarization pipeline
to guide speaker clustering (prevents collapsing multiple speakers into
one cluster when the recording has a dominant near-mic speaker).

Additive, idempotent migration:
  1. ADD COLUMN IF NOT EXISTS expected_speakers INTEGER NULL

All existing meetings default safely to NULL (auto-detect).
"""

from typing import Sequence, Union

from alembic import op


revision: str = "f1a2b3c4d5e6"
down_revision: Union[str, Sequence[str], None] = "f0a1b2c3d4e5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        "ALTER TABLE meetings "
        "ADD COLUMN IF NOT EXISTS expected_speakers INTEGER NULL"
    )


def downgrade() -> None:
    op.execute(
        "ALTER TABLE meetings DROP COLUMN IF EXISTS expected_speakers"
    )
