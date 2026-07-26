"""Merge heads and build full schema

Revision ID: a1b2c3d4e5f6
Revises: 1457aaa5273a, 9909b71f8e18
Create Date: 2026-07-26 12:00:00.000000

Context
-------
The migration history has two diverged heads that both hang off 0fb700c8f8dc:

  Branch A: 1457aaa5273a  — creates 8 AI storage tables (meeting_chunks had
            only 6 columns: id, meeting_id, chunk_index, text,
            embedding_status, created_at)

  Branch B: 9909b71f8e18  — adds AI pipeline output columns to meetings
            (language, raw_transcript, transcript, speaker_transcript,
            ocr_results) and widens file_key / file_size / status.

The live database was STAMPED at 1457aaa5273a but never had any DDL run
against it — only alembic_version exists. No application tables are
present at all.

This migration:
  1. Merges both heads into a single linear history.
  2. Builds the COMPLETE schema from scratch (all tables, all columns,
     all indexes) since the DB is effectively empty.
  3. Adds the four new columns to meeting_chunks that Phase 3 Module 1
     requires but that 1457aaa5273a did not include:
       - speaker          VARCHAR(255)   NULL
       - start_time       FLOAT          NULL
       - end_time         FLOAT          NULL
       - chunk_metadata   JSON           NULL
  4. Adds two composite indexes on meeting_chunks that the ORM model
     declares:
       - ix_meeting_chunks_meeting_id_chunk_index   (UNIQUE)
       - ix_meeting_chunks_meeting_id_embedding_status

All CREATE TABLE / CREATE INDEX calls use checkfirst=True so that
running this migration against a partially initialised DB is safe.

After this migration the alembic_version table will contain a single row:
    a1b2c3d4e5f6
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


# ---------------------------------------------------------------------------
# Revision identifiers
# ---------------------------------------------------------------------------
revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, Sequence[str], None] = ("1457aaa5273a", "9909b71f8e18")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# ---------------------------------------------------------------------------
# upgrade
# ---------------------------------------------------------------------------

def upgrade() -> None:
    """Build the complete Plenary AI schema from scratch.

    Safe to run against an empty DB or a partially-initialised one —
    every CREATE TABLE uses checkfirst=True and every CREATE INDEX
    checks for existence before executing.
    """

    # ------------------------------------------------------------------
    # 1. users
    # ------------------------------------------------------------------
    op.create_table(
        "users",
        sa.Column("id",            sa.Integer(),                   nullable=False),
        sa.Column("full_name",     sa.String(length=150),          nullable=False),
        sa.Column("email",         sa.String(length=255),          nullable=False),
        sa.Column("password_hash", sa.String(length=255),          nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "ix_users_id",    "users", ["id"],    unique=False, if_not_exists=True
    )
    op.create_index(
        "ix_users_email", "users", ["email"], unique=True,  if_not_exists=True
    )

    # ------------------------------------------------------------------
    # 2. meetings
    #    Includes every column from phases 1 → 2.1 → branch B (9909b71f8e18)
    # ------------------------------------------------------------------
    op.create_table(
        "meetings",
        sa.Column("id",          sa.Integer(),           nullable=False),
        sa.Column("title",       sa.String(length=255),  nullable=False),
        sa.Column("description", sa.Text(),              nullable=True),
        sa.Column("uploaded_by", sa.Integer(),           nullable=False),

        # Upload metadata
        sa.Column("file_key",   sa.String(length=1024), nullable=True),
        sa.Column("file_size",  sa.Integer(),            nullable=True),
        sa.Column("mime_type",  sa.String(length=100),   nullable=True),

        # Processing lifecycle
        sa.Column(
            "status",
            sa.String(length=50),
            server_default="uploaded",
            nullable=False,
        ),
        sa.Column(
            "progress",
            sa.Integer(),
            server_default="0",
            nullable=False,
        ),
        sa.Column("error_message",           sa.Text(),                  nullable=True),
        sa.Column("processing_started_at",   sa.DateTime(timezone=True), nullable=True),
        sa.Column("processing_completed_at", sa.DateTime(timezone=True), nullable=True),

        # AI pipeline outputs (branch B / 9909b71f8e18)
        sa.Column("language",           sa.String(length=10), nullable=True),
        sa.Column("duration",           sa.Float(),           nullable=True),
        sa.Column("raw_transcript",     sa.Text(),            nullable=True),
        sa.Column("transcript",         sa.Text(),            nullable=True),
        sa.Column("speaker_transcript", sa.Text(),            nullable=True),
        sa.Column("ocr_results",        sa.Text(),            nullable=True),

        # Timestamps
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),

        sa.ForeignKeyConstraint(["uploaded_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "ix_meetings_id", "meetings", ["id"], unique=False, if_not_exists=True
    )

    # ------------------------------------------------------------------
    # 3. transcripts
    # ------------------------------------------------------------------
    op.create_table(
        "transcripts",
        sa.Column("id",         sa.Integer(),              nullable=False),
        sa.Column("meeting_id", sa.Integer(),              nullable=False),
        sa.Column("speaker",    sa.String(length=255),     nullable=True),
        sa.Column("text",       sa.Text(),                 nullable=False),
        sa.Column("start_time", sa.Float(),                nullable=True),
        sa.Column("end_time",   sa.Float(),                nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.ForeignKeyConstraint(["meeting_id"], ["meetings.id"]),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "ix_transcripts_id", "transcripts", ["id"], unique=False, if_not_exists=True
    )

    # ------------------------------------------------------------------
    # 4. ocr_results
    # ------------------------------------------------------------------
    op.create_table(
        "ocr_results",
        sa.Column("id",              sa.Integer(), nullable=False),
        sa.Column("meeting_id",      sa.Integer(), nullable=False),
        sa.Column("frame_timestamp", sa.Float(),   nullable=True),
        sa.Column("text",            sa.Text(),    nullable=True),
        sa.Column("confidence",      sa.Float(),   nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.ForeignKeyConstraint(["meeting_id"], ["meetings.id"]),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "ix_ocr_results_id", "ocr_results", ["id"], unique=False, if_not_exists=True
    )

    # ------------------------------------------------------------------
    # 5. meeting_chunks
    #    Full set of columns: the 6 from 1457aaa5273a PLUS the 4 new
    #    Phase 3 Module 1 columns (speaker, start_time, end_time,
    #    chunk_metadata) PLUS composite indexes.
    # ------------------------------------------------------------------
    op.create_table(
        "meeting_chunks",
        sa.Column("id",           sa.Integer(),          nullable=False),
        sa.Column("meeting_id",   sa.Integer(),          nullable=False),
        sa.Column("chunk_index",  sa.Integer(),          nullable=False),
        sa.Column("text",         sa.Text(),             nullable=False),

        # Phase 3 Module 1 additions
        sa.Column("speaker",      sa.String(length=255), nullable=True),
        sa.Column("start_time",   sa.Float(),            nullable=True),
        sa.Column("end_time",     sa.Float(),            nullable=True),
        sa.Column("chunk_metadata", sa.JSON(),           nullable=True),

        sa.Column(
            "embedding_status",
            sa.String(length=50),
            server_default="pending",
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.ForeignKeyConstraint(
            ["meeting_id"], ["meetings.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    # Single-column indexes
    op.create_index(
        "ix_meeting_chunks_id",
        "meeting_chunks", ["id"],
        unique=False, if_not_exists=True,
    )
    op.create_index(
        "ix_meeting_chunks_meeting_id",
        "meeting_chunks", ["meeting_id"],
        unique=False, if_not_exists=True,
    )
    op.create_index(
        "ix_meeting_chunks_embedding_status",
        "meeting_chunks", ["embedding_status"],
        unique=False, if_not_exists=True,
    )
    # Composite indexes declared on the ORM model
    op.create_index(
        "ix_meeting_chunks_meeting_id_chunk_index",
        "meeting_chunks", ["meeting_id", "chunk_index"],
        unique=True, if_not_exists=True,
    )
    op.create_index(
        "ix_meeting_chunks_meeting_id_embedding_status",
        "meeting_chunks", ["meeting_id", "embedding_status"],
        unique=False, if_not_exists=True,
    )

    # ------------------------------------------------------------------
    # 6. summaries
    # ------------------------------------------------------------------
    op.create_table(
        "summaries",
        sa.Column("id",           sa.Integer(),          nullable=False),
        sa.Column("meeting_id",   sa.Integer(),          nullable=False),
        sa.Column("summary",      sa.Text(),             nullable=False),
        sa.Column("model_used",   sa.String(length=255), nullable=True),
        sa.Column(
            "generated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.ForeignKeyConstraint(["meeting_id"], ["meetings.id"]),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "ix_summaries_id", "summaries", ["id"], unique=False, if_not_exists=True
    )

    # ------------------------------------------------------------------
    # 7. action_items
    # ------------------------------------------------------------------
    op.create_table(
        "action_items",
        sa.Column("id",         sa.Integer(),          nullable=False),
        sa.Column("meeting_id", sa.Integer(),          nullable=False),
        sa.Column("task",       sa.Text(),             nullable=False),
        sa.Column("assignee",   sa.String(length=255), nullable=True),
        sa.Column("deadline",   sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "status",
            sa.String(length=50),
            server_default="open",
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.ForeignKeyConstraint(["meeting_id"], ["meetings.id"]),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "ix_action_items_id", "action_items", ["id"], unique=False, if_not_exists=True
    )

    # ------------------------------------------------------------------
    # 8. key_decisions
    # ------------------------------------------------------------------
    op.create_table(
        "key_decisions",
        sa.Column("id",         sa.Integer(),          nullable=False),
        sa.Column("meeting_id", sa.Integer(),          nullable=False),
        sa.Column("decision",   sa.Text(),             nullable=False),
        sa.Column("speaker",    sa.String(length=255), nullable=True),
        sa.Column("timestamp",  sa.Float(),            nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.ForeignKeyConstraint(["meeting_id"], ["meetings.id"]),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "ix_key_decisions_id",
        "key_decisions", ["id"],
        unique=False, if_not_exists=True,
    )

    # ------------------------------------------------------------------
    # 9. meeting_questions
    # ------------------------------------------------------------------
    op.create_table(
        "meeting_questions",
        sa.Column("id",         sa.Integer(), nullable=False),
        sa.Column("meeting_id", sa.Integer(), nullable=False),
        sa.Column("question",   sa.Text(),    nullable=False),
        sa.Column("answer",     sa.Text(),    nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.ForeignKeyConstraint(["meeting_id"], ["meetings.id"]),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "ix_meeting_questions_id",
        "meeting_questions", ["id"],
        unique=False, if_not_exists=True,
    )

    # ------------------------------------------------------------------
    # 10. processing_logs
    # ------------------------------------------------------------------
    op.create_table(
        "processing_logs",
        sa.Column("id",         sa.Integer(),          nullable=False),
        sa.Column("meeting_id", sa.Integer(),          nullable=False),
        sa.Column("stage",      sa.String(length=255), nullable=False),
        sa.Column("message",    sa.Text(),             nullable=False),
        sa.Column(
            "log_level",
            sa.String(length=50),
            server_default="info",
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.ForeignKeyConstraint(["meeting_id"], ["meetings.id"]),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "ix_processing_logs_id",
        "processing_logs", ["id"],
        unique=False, if_not_exists=True,
    )


# ---------------------------------------------------------------------------
# downgrade
# ---------------------------------------------------------------------------

def downgrade() -> None:
    """Drop the complete schema in reverse dependency order.

    This restores the database to the empty state it was in before this
    migration ran (only alembic_version exists, stamped at the two
    parent revisions).
    """
    # Drop child tables first (FK constraints)
    op.drop_index("ix_processing_logs_id",    table_name="processing_logs")
    op.drop_table("processing_logs")

    op.drop_index("ix_meeting_questions_id",  table_name="meeting_questions")
    op.drop_table("meeting_questions")

    op.drop_index("ix_key_decisions_id",      table_name="key_decisions")
    op.drop_table("key_decisions")

    op.drop_index("ix_action_items_id",       table_name="action_items")
    op.drop_table("action_items")

    op.drop_index("ix_summaries_id",          table_name="summaries")
    op.drop_table("summaries")

    # meeting_chunks — drop all indexes before table
    op.drop_index(
        "ix_meeting_chunks_meeting_id_embedding_status",
        table_name="meeting_chunks",
    )
    op.drop_index(
        "ix_meeting_chunks_meeting_id_chunk_index",
        table_name="meeting_chunks",
    )
    op.drop_index(
        "ix_meeting_chunks_embedding_status",
        table_name="meeting_chunks",
    )
    op.drop_index(
        "ix_meeting_chunks_meeting_id",
        table_name="meeting_chunks",
    )
    op.drop_index("ix_meeting_chunks_id",     table_name="meeting_chunks")
    op.drop_table("meeting_chunks")

    op.drop_index("ix_ocr_results_id",        table_name="ocr_results")
    op.drop_table("ocr_results")

    op.drop_index("ix_transcripts_id",        table_name="transcripts")
    op.drop_table("transcripts")

    # Drop meetings before users (FK: meetings.uploaded_by → users.id)
    op.drop_index("ix_meetings_id",           table_name="meetings")
    op.drop_table("meetings")

    op.drop_index("ix_users_email",           table_name="users")
    op.drop_index("ix_users_id",              table_name="users")
    op.drop_table("users")
