"""merge_parallel_migrations

Revision ID: 93a73e04c118
Revises: f1e2d3c4b5a6, b7c8d9e0f1a2
Create Date: 2026-07-31 00:55:07.305085

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '93a73e04c118'
down_revision: Union[str, Sequence[str], None] = ('f1e2d3c4b5a6', 'b7c8d9e0f1a2')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
