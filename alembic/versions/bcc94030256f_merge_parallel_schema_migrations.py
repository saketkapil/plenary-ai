"""Merge parallel schema migrations

Revision ID: bcc94030256f
Revises: 94519013559a, f1e2d3c4b5a6
Create Date: 2026-07-30 01:00:12.002034

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'bcc94030256f'
down_revision: Union[str, Sequence[str], None] = ('94519013559a', 'f1e2d3c4b5a6')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
