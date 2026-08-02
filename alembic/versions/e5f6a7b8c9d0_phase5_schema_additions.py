"""phase5_schema_additions

Revision ID: e5f6a7b8c9d0
Revises: 58a7244215f6, c5bbaac15bb5
Create Date: 2026-08-02 00:00:00.000000

Stage 1 gap-fixes + Stage 2 new tables, all additive, all idempotent.

Stage 1 — Confirmed schema gaps (additive columns only):
  1. meeting_chunks:  ADD COLUMN IF NOT EXISTS token_count INTEGER
  2. key_decisions:   ADD COLUMN IF NOT EXISTS confidence FLOAT
  3. meeting_questions: ADD COLUMN IF NOT EXISTS citations TEXT
  4. users:           ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT FALSE
  5. agent_output_cache: ADD COLUMN IF NOT EXISTS cache_hit BOOLEAN,
                          cache_key VARCHAR(512), cache_expiry TIMESTAMPTZ

Stage 2 — New tables (all IF NOT EXISTS):
  6.  processing_metrics   (Module 5 — per-meeting timing)
  7.  token_usage          (Backend Support 2)
  8.  ai_costs             (Backend Support 3)
  9.  guardrail_events     (Backend Support 4)
  10. model_routing_log    (Backend Support 5)
  11. ai_config            (Backend Support 7)

All operations use IF NOT EXISTS / IF EXISTS guards for full idempotency.
No existing columns, rows, or tables are modified or dropped.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "e5f6a7b8c9d0"
down_revision: Union[str, Sequence[str], None] = ("58a7244215f6", "c5bbaac15bb5")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ------------------------------------------------------------------
    # Stage 1 gap-fixes
    # ------------------------------------------------------------------

    # 1. meeting_chunks — add token_count
    op.execute(
        "ALTER TABLE meeting_chunks "
        "ADD COLUMN IF NOT EXISTS token_count INTEGER"
    )

    # 2. key_decisions — add confidence score
    op.execute(
        "ALTER TABLE key_decisions "
        "ADD COLUMN IF NOT EXISTS confidence FLOAT"
    )

    # 3. meeting_questions — add citations (JSON text blob)
    op.execute(
        "ALTER TABLE meeting_questions "
        "ADD COLUMN IF NOT EXISTS citations TEXT"
    )

    # 4. users — add is_admin flag (minimal admin-role mechanism)
    op.execute(
        "ALTER TABLE users "
        "ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE"
    )

    # 5. agent_output_cache — extend with BS1 cache metadata columns
    op.execute(
        """
        ALTER TABLE agent_output_cache
          ADD COLUMN IF NOT EXISTS cache_hit  BOOLEAN NOT NULL DEFAULT FALSE,
          ADD COLUMN IF NOT EXISTS cache_key  VARCHAR(512),
          ADD COLUMN IF NOT EXISTS cache_expiry TIMESTAMPTZ
        """
    )

    # ------------------------------------------------------------------
    # Stage 2 — New tables
    # ------------------------------------------------------------------

    # 6. processing_metrics (Module 5)
    #    Computed from processing_log timestamps — one row per meeting.
    op.create_table(
        "processing_metrics",
        sa.Column("id",                  sa.Integer(),                   nullable=False),
        sa.Column("meeting_id",          sa.Integer(),                   nullable=False),
        sa.Column("duration",            sa.Float(),                     nullable=True),
        sa.Column("transcription_time",  sa.Float(),                     nullable=True),
        sa.Column("diarization_time",    sa.Float(),                     nullable=True),
        sa.Column("ocr_time",            sa.Float(),                     nullable=True),
        sa.Column("embedding_time",      sa.Float(),                     nullable=True),
        sa.Column("llm_time",            sa.Float(),                     nullable=True),
        sa.Column("total_time",          sa.Float(),                     nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.ForeignKeyConstraint(["meeting_id"], ["meetings.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "ix_processing_metrics_id",
        "processing_metrics", ["id"],
        unique=False, if_not_exists=True,
    )
    op.create_index(
        "ix_processing_metrics_meeting_id",
        "processing_metrics", ["meeting_id"],
        unique=False, if_not_exists=True,
    )

    # 7. token_usage (Backend Support 2)
    #    Will be empty until teammate's Token Manager is integrated.
    op.create_table(
        "token_usage",
        sa.Column("id",          sa.Integer(),                   nullable=False),
        sa.Column("meeting_id",  sa.Integer(),                   nullable=True),
        sa.Column("agent",       sa.String(length=100),          nullable=True),
        sa.Column("tokens",      sa.Integer(),                   nullable=True),
        sa.Column("model",       sa.String(length=200),          nullable=True),
        sa.Column(
            "timestamp",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.ForeignKeyConstraint(
            ["meeting_id"], ["meetings.id"], ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "ix_token_usage_id",
        "token_usage", ["id"],
        unique=False, if_not_exists=True,
    )
    op.create_index(
        "ix_token_usage_meeting_id",
        "token_usage", ["meeting_id"],
        unique=False, if_not_exists=True,
    )

    # 8. ai_costs (Backend Support 3)
    #    Will be empty until teammate's Cost Tracker is integrated.
    op.create_table(
        "ai_costs",
        sa.Column("id",          sa.Integer(),                   nullable=False),
        sa.Column("meeting_id",  sa.Integer(),                   nullable=True),
        sa.Column("user_id",     sa.Integer(),                   nullable=True),
        sa.Column("model",       sa.String(length=200),          nullable=True),
        sa.Column("tokens",      sa.Integer(),                   nullable=True),
        sa.Column("cost",        sa.Float(),                     nullable=True),
        sa.Column("latency",     sa.Float(),                     nullable=True),  # seconds
        sa.Column(
            "timestamp",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.ForeignKeyConstraint(
            ["meeting_id"], ["meetings.id"], ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "ix_ai_costs_id",
        "ai_costs", ["id"],
        unique=False, if_not_exists=True,
    )
    op.create_index(
        "ix_ai_costs_meeting_id",
        "ai_costs", ["meeting_id"],
        unique=False, if_not_exists=True,
    )

    # 9. guardrail_events (Backend Support 4)
    #    Guardrails reportedly "Injected" — this is pure plumbing for log storage.
    op.create_table(
        "guardrail_events",
        sa.Column("id",                    sa.Integer(),                   nullable=False),
        sa.Column("meeting_id",            sa.Integer(),                   nullable=True),
        sa.Column("user_id",               sa.Integer(),                   nullable=True),
        sa.Column("prompt_injection_flag", sa.Boolean(),                   nullable=True, server_default="false"),
        sa.Column("grounding_score",       sa.Float(),                     nullable=True),
        sa.Column("blocked",               sa.Boolean(),                   nullable=True, server_default="false"),
        sa.Column("reason",                sa.Text(),                      nullable=True),
        sa.Column("raw_input",             sa.Text(),                      nullable=True),
        sa.Column(
            "timestamp",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.ForeignKeyConstraint(
            ["meeting_id"], ["meetings.id"], ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "ix_guardrail_events_id",
        "guardrail_events", ["id"],
        unique=False, if_not_exists=True,
    )
    op.create_index(
        "ix_guardrail_events_meeting_id",
        "guardrail_events", ["meeting_id"],
        unique=False, if_not_exists=True,
    )

    # 10. model_routing_log (Backend Support 5)
    #     Will be empty until teammate's Model Router is implemented.
    op.create_table(
        "model_routing_log",
        sa.Column("id",            sa.Integer(),                   nullable=False),
        sa.Column("meeting_id",    sa.Integer(),                   nullable=True),
        sa.Column("selected_model",sa.String(length=200),          nullable=True),
        sa.Column("reason",        sa.Text(),                      nullable=True),
        sa.Column("latency",       sa.Float(),                     nullable=True),  # seconds
        sa.Column("quality_score", sa.Float(),                     nullable=True),
        sa.Column(
            "timestamp",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.ForeignKeyConstraint(
            ["meeting_id"], ["meetings.id"], ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "ix_model_routing_log_id",
        "model_routing_log", ["id"],
        unique=False, if_not_exists=True,
    )
    op.create_index(
        "ix_model_routing_log_meeting_id",
        "model_routing_log", ["meeting_id"],
        unique=False, if_not_exists=True,
    )

    # 11. ai_config (Backend Support 7)
    #     Key-value store for hot-reloadable AI configuration.
    op.create_table(
        "ai_config",
        sa.Column("id",          sa.Integer(),          nullable=False),
        sa.Column("key",         sa.String(length=100), nullable=False),
        sa.Column("value",       sa.Text(),             nullable=False),
        sa.Column("description", sa.Text(),             nullable=True),
        sa.Column("requires_restart", sa.Boolean(),     nullable=False, server_default="false"),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.Column("updated_by",  sa.Integer(),          nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("key", name="uq_ai_config_key"),
        if_not_exists=True,
    )
    op.create_index(
        "ix_ai_config_id",
        "ai_config", ["id"],
        unique=False, if_not_exists=True,
    )
    op.create_index(
        "ix_ai_config_key",
        "ai_config", ["key"],
        unique=True, if_not_exists=True,
    )


def downgrade() -> None:
    # Drop new tables in reverse order
    op.drop_index("ix_ai_config_key",            table_name="ai_config")
    op.drop_index("ix_ai_config_id",             table_name="ai_config")
    op.drop_table("ai_config")

    op.drop_index("ix_model_routing_log_meeting_id", table_name="model_routing_log")
    op.drop_index("ix_model_routing_log_id",     table_name="model_routing_log")
    op.drop_table("model_routing_log")

    op.drop_index("ix_guardrail_events_meeting_id", table_name="guardrail_events")
    op.drop_index("ix_guardrail_events_id",      table_name="guardrail_events")
    op.drop_table("guardrail_events")

    op.drop_index("ix_ai_costs_meeting_id",      table_name="ai_costs")
    op.drop_index("ix_ai_costs_id",              table_name="ai_costs")
    op.drop_table("ai_costs")

    op.drop_index("ix_token_usage_meeting_id",   table_name="token_usage")
    op.drop_index("ix_token_usage_id",           table_name="token_usage")
    op.drop_table("token_usage")

    op.drop_index("ix_processing_metrics_meeting_id", table_name="processing_metrics")
    op.drop_index("ix_processing_metrics_id",    table_name="processing_metrics")
    op.drop_table("processing_metrics")

    # Drop Stage 1 added columns
    op.execute(
        "ALTER TABLE agent_output_cache "
        "DROP COLUMN IF EXISTS cache_expiry, "
        "DROP COLUMN IF EXISTS cache_key, "
        "DROP COLUMN IF EXISTS cache_hit"
    )
    op.execute(
        "ALTER TABLE users DROP COLUMN IF EXISTS is_admin"
    )
    op.execute(
        "ALTER TABLE meeting_questions DROP COLUMN IF EXISTS citations"
    )
    op.execute(
        "ALTER TABLE key_decisions DROP COLUMN IF EXISTS confidence"
    )
    op.execute(
        "ALTER TABLE meeting_chunks DROP COLUMN IF EXISTS token_count"
    )
