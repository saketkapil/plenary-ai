"""merge_phase2_and_parallel_branches

Revision ID: 58a7244215f6
Revises: 7256f75ab26f, 93a73e04c118
Create Date: 2026-08-02 15:40:12.153229

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '58a7244215f6'
down_revision: Union[str, Sequence[str], None] = ('7256f75ab26f', '93a73e04c118')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
