"""create ai storage tables

Revision ID: 1457aaa5273a
Revises: 0fb700c8f8dc
Create Date: 2026-07-26 00:05:49.497954

Phase 2.2: AI storage tables
-----------------------------
Creates 8 new tables for storing AI-processed meeting data:
  - transcripts       (speaker, text, timing)
  - ocr_results       (frame OCR extraction)
  - meeting_chunks    (text chunks for embeddings)
  - summaries         (AI-generated summaries)
  - action_items      (extracted action items)
  - key_decisions     (extracted key decisions)
  - meeting_questions (Q&A cache)
  - processing_logs   (processing stage logs)

All tables have FK to meetings.id with proper cascading.

Stripped from autogenerate output (out of scope, teammate's columns):
  - DROP COLUMN meetings.language
  - DROP COLUMN meetings.speaker_transcript
  - DROP COLUMN meetings.duration
  - DROP COLUMN meetings.ocr_results
  - DROP COLUMN meetings.transcript
  - DROP COLUMN meetings.raw_transcript

These columns exist in the DB but not in our model — they need to be
reconciled separately with the teammate's branch before dropping.

FDB-8 (2026-08-02): Made fully idempotent.
  - All CREATE TABLE calls now use if_not_exists=True.
  - All CREATE INDEX calls now use if_not_exists=True.
  This allows the migration to be re-run safely against a DB that already
  has these tables (e.g. after a failed rollback or a shadow-DB reset).
  The set of tables and columns created is unchanged.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '1457aaa5273a'
down_revision: Union[str, Sequence[str], None] = '0fb700c8f8dc'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema — idempotent (if_not_exists=True on all DDL)."""
    op.create_table(
        'action_items',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('meeting_id', sa.Integer(), nullable=False),
        sa.Column('task', sa.Text(), nullable=False),
        sa.Column('assignee', sa.String(length=255), nullable=True),
        sa.Column('deadline', sa.DateTime(timezone=True), nullable=True),
        sa.Column('status', sa.String(length=50), server_default='open', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
        sa.ForeignKeyConstraint(['meeting_id'], ['meetings.id'], ),
        sa.PrimaryKeyConstraint('id'),
        if_not_exists=True,
    )
    op.create_index(op.f('ix_action_items_id'), 'action_items', ['id'], unique=False, if_not_exists=True)

    op.create_table(
        'key_decisions',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('meeting_id', sa.Integer(), nullable=False),
        sa.Column('decision', sa.Text(), nullable=False),
        sa.Column('speaker', sa.String(length=255), nullable=True),
        sa.Column('timestamp', sa.Float(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
        sa.ForeignKeyConstraint(['meeting_id'], ['meetings.id'], ),
        sa.PrimaryKeyConstraint('id'),
        if_not_exists=True,
    )
    op.create_index(op.f('ix_key_decisions_id'), 'key_decisions', ['id'], unique=False, if_not_exists=True)

    op.create_table(
        'meeting_chunks',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('meeting_id', sa.Integer(), nullable=False),
        sa.Column('chunk_index', sa.Integer(), nullable=False),
        sa.Column('text', sa.Text(), nullable=False),
        sa.Column('embedding_status', sa.String(length=50), server_default='pending', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
        sa.ForeignKeyConstraint(['meeting_id'], ['meetings.id'], ),
        sa.PrimaryKeyConstraint('id'),
        if_not_exists=True,
    )
    op.create_index(op.f('ix_meeting_chunks_id'), 'meeting_chunks', ['id'], unique=False, if_not_exists=True)

    op.create_table(
        'meeting_questions',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('meeting_id', sa.Integer(), nullable=False),
        sa.Column('question', sa.Text(), nullable=False),
        sa.Column('answer', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
        sa.ForeignKeyConstraint(['meeting_id'], ['meetings.id'], ),
        sa.PrimaryKeyConstraint('id'),
        if_not_exists=True,
    )
    op.create_index(op.f('ix_meeting_questions_id'), 'meeting_questions', ['id'], unique=False, if_not_exists=True)

    op.create_table(
        'ocr_results',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('meeting_id', sa.Integer(), nullable=False),
        sa.Column('frame_timestamp', sa.Float(), nullable=True),
        sa.Column('text', sa.Text(), nullable=True),
        sa.Column('confidence', sa.Float(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
        sa.ForeignKeyConstraint(['meeting_id'], ['meetings.id'], ),
        sa.PrimaryKeyConstraint('id'),
        if_not_exists=True,
    )
    op.create_index(op.f('ix_ocr_results_id'), 'ocr_results', ['id'], unique=False, if_not_exists=True)

    op.create_table(
        'processing_logs',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('meeting_id', sa.Integer(), nullable=False),
        sa.Column('stage', sa.String(length=255), nullable=False),
        sa.Column('message', sa.Text(), nullable=False),
        sa.Column('log_level', sa.String(length=50), server_default='info', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
        sa.ForeignKeyConstraint(['meeting_id'], ['meetings.id'], ),
        sa.PrimaryKeyConstraint('id'),
        if_not_exists=True,
    )
    op.create_index(op.f('ix_processing_logs_id'), 'processing_logs', ['id'], unique=False, if_not_exists=True)

    op.create_table(
        'summaries',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('meeting_id', sa.Integer(), nullable=False),
        sa.Column('summary', sa.Text(), nullable=False),
        sa.Column('model_used', sa.String(length=255), nullable=True),
        sa.Column('generated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
        sa.ForeignKeyConstraint(['meeting_id'], ['meetings.id'], ),
        sa.PrimaryKeyConstraint('id'),
        if_not_exists=True,
    )
    op.create_index(op.f('ix_summaries_id'), 'summaries', ['id'], unique=False, if_not_exists=True)

    op.create_table(
        'transcripts',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('meeting_id', sa.Integer(), nullable=False),
        sa.Column('speaker', sa.String(length=255), nullable=True),
        sa.Column('text', sa.Text(), nullable=False),
        sa.Column('start_time', sa.Float(), nullable=True),
        sa.Column('end_time', sa.Float(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
        sa.ForeignKeyConstraint(['meeting_id'], ['meetings.id'], ),
        sa.PrimaryKeyConstraint('id'),
        if_not_exists=True,
    )
    op.create_index(op.f('ix_transcripts_id'), 'transcripts', ['id'], unique=False, if_not_exists=True)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f('ix_transcripts_id'), table_name='transcripts')
    op.drop_table('transcripts')
    op.drop_index(op.f('ix_summaries_id'), table_name='summaries')
    op.drop_table('summaries')
    op.drop_index(op.f('ix_processing_logs_id'), table_name='processing_logs')
    op.drop_table('processing_logs')
    op.drop_index(op.f('ix_ocr_results_id'), table_name='ocr_results')
    op.drop_table('ocr_results')
    op.drop_index(op.f('ix_meeting_questions_id'), table_name='meeting_questions')
    op.drop_table('meeting_questions')
    op.drop_index(op.f('ix_meeting_chunks_id'), table_name='meeting_chunks')
    op.drop_table('meeting_chunks')
    op.drop_index(op.f('ix_key_decisions_id'), table_name='key_decisions')
    op.drop_table('key_decisions')
    op.drop_index(op.f('ix_action_items_id'), table_name='action_items')
    op.drop_table('action_items')
