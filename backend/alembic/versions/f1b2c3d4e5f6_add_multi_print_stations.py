"""add multi print_stations json to categories and products

Revision ID: f1b2c3d4e5f6
Revises: e8a4b2c9d1f0
Create Date: 2026-11-28 13:33:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'f1b2c3d4e5f6'
down_revision: Union[str, Sequence[str], None] = 'e8a4b2c9d1f0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'categories',
        sa.Column('print_stations', sa.JSON(), nullable=False, server_default='[]'),
    )
    op.add_column(
        'products',
        sa.Column('print_stations', sa.JSON(), nullable=False, server_default='[]'),
    )


def downgrade() -> None:
    op.drop_column('products', 'print_stations')
    op.drop_column('categories', 'print_stations')
