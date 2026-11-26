"""add_can_make_preps_to_inventory_items

Revision ID: 9c678129de42
Revises: 8a5893788a7f
Create Date: 2026-11-21 22:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '9c678129de42'
down_revision: Union[str, None] = '8a5893788a7f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('inventory_items', sa.Column('can_make_preps', sa.Boolean(), server_default='true', nullable=False))


def downgrade() -> None:
    op.drop_column('inventory_items', 'can_make_preps')
