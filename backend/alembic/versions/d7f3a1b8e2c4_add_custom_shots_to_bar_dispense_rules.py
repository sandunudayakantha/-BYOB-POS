"""add custom_shots to bar_dispense_rules

Revision ID: d7f3a1b8e2c4
Revises: c4d8e2f1a9b0
Create Date: 2026-11-28 11:45:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd7f3a1b8e2c4'
down_revision: Union[str, Sequence[str], None] = 'c4d8e2f1a9b0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'bar_dispense_rules',
        sa.Column('custom_shots', sa.JSON(), nullable=False, server_default='[]'),
    )


def downgrade() -> None:
    op.drop_column('bar_dispense_rules', 'custom_shots')
