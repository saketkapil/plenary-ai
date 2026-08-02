"""Merge parallel migration heads

Revision ID: c5bbaac15bb5
Revises: 94519013559a, f1e2d3c4b5a6
Create Date: 2026-07-31 00:59:08.620079

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c5bbaac15bb5'
down_revision: Union[str, Sequence[str], None] = ('94519013559a', 'f1e2d3c4b5a6')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
