"""add requires_recipe to products

Revision ID: t1b2c3d4e5f6
Revises: s0a1b2c3d4e5
Create Date: 2026-12-31 17:17:00.000000
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "t1b2c3d4e5f6"
down_revision: Union[str, Sequence[str], None] = "s0a1b2c3d4e5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "products",
        sa.Column("requires_recipe", sa.Boolean(), server_default=sa.text("true"), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("products", "requires_recipe")
