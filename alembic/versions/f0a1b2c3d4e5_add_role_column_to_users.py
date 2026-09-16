"""add_role_column_to_users

Revision ID: f0a1b2c3d4e5
Revises: e5f6a7b8c9d0
Create Date: 2026-09-16 12:00:00.000000

Phase 6 — Admin Panel: Add role column to users table.

Additive, idempotent migration:
  1. ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'user'
  2. UPDATE users SET role = 'admin' WHERE is_admin = TRUE

All existing users default safely to 'user'.
Users with is_admin=TRUE are migrated to role='admin'.
"""

from typing import Sequence, Union

from alembic import op


revision: str = "f0a1b2c3d4e5"
down_revision: Union[str, Sequence[str], None] = "e5f6a7b8c9d0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Add role column (idempotent)
    op.execute(
        "ALTER TABLE users "
        "ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'user'"
    )

    # 2. Sync existing is_admin=TRUE users to role='admin'
    op.execute(
        "UPDATE users SET role = 'admin' WHERE is_admin = TRUE AND role != 'admin'"
    )


def downgrade() -> None:
    op.execute(
        "ALTER TABLE users DROP COLUMN IF EXISTS role"
    )
