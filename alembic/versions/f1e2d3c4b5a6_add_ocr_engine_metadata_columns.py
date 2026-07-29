"""add_ocr_engine_metadata_columns

Revision ID: f1e2d3c4b5a6
Revises: ec642e861af1
Create Date: 2026-07-29 00:00:00.000000

Context
-------
backend/services/ai/pipeline.py writes three audit-metadata fields to
OCRResult rows that do not exist in the ocr_results table schema:

    pipeline._stage_persist():
        OCRResultModel(
            ...
            engine_used=ocr.engine_used if idx == 0 else None,
            total_frames_sampled=ocr.total_frames_sampled if idx == 0 else None,
            frames_with_text=ocr.frames_with_text if idx == 0 else None,
        )

Without these columns every processing run via MeetingProcessingPipeline
(the real pipeline) raises a column-not-found error when it tries to
persist OCR results.

Changes
-------
Three nullable columns added to ocr_results (all optional / audit-only):

  engine_used           VARCHAR(50)  NULL
      OCR engine that produced this row: 'easyocr', 'paddleocr',
      'tesseract', or 'none' (audio-only).  Only populated on the FIRST
      row per meeting (idx == 0 in pipeline._stage_persist).

  total_frames_sampled  INTEGER      NULL
      Total video frames examined by the OCR stage.  Also first-row only.

  frames_with_text      INTEGER      NULL
      Number of frames where text was detected.  Also first-row only.

All three use ADD COLUMN IF NOT EXISTS so the migration is idempotent and
safe to run against a DB that already has the columns.

No existing rows or columns are modified.  No data is destroyed.
No back-fill is needed — NULL is the correct value for rows written before
this migration (they were produced by ProcessingService/MockAI which never
populated these fields).

Note on ProcessingService path
-------------------------------
ProcessingService._persist_ocr() uses only frame_timestamp / text /
confidence (via AIInterface OCRResult).  The three new columns will be
NULL for rows written through that path.  That is intentional — they are
pipeline-level audit fields, not part of the per-frame content.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


# ---------------------------------------------------------------------------
# Revision identifiers
# ---------------------------------------------------------------------------
revision: str = "f1e2d3c4b5a6"
down_revision: Union[str, Sequence[str], None] = "ec642e861af1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add OCR engine audit-metadata columns to ocr_results."""
    op.execute(
        """
        ALTER TABLE ocr_results
          ADD COLUMN IF NOT EXISTS engine_used          VARCHAR(50),
          ADD COLUMN IF NOT EXISTS total_frames_sampled INTEGER,
          ADD COLUMN IF NOT EXISTS frames_with_text     INTEGER
        """
    )


def downgrade() -> None:
    """Remove OCR engine audit-metadata columns from ocr_results."""
    op.execute(
        """
        ALTER TABLE ocr_results
          DROP COLUMN IF EXISTS frames_with_text,
          DROP COLUMN IF EXISTS total_frames_sampled,
          DROP COLUMN IF EXISTS engine_used
        """
    )
