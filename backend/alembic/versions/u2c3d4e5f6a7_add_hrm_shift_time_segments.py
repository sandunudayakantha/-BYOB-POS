"""add time_segments json column to hrm_shifts

Revision ID: u2c3d4e5f6a7
Revises: t1b2c3d4e5f6
Create Date: 2027-01-01 11:59:00.000000
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "u2c3d4e5f6a7"
down_revision: Union[str, Sequence[str], None] = "t1b2c3d4e5f6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "hrm_shifts",
        sa.Column("time_segments", sa.JSON(), server_default=sa.text("'[]'"), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("hrm_shifts", "time_segments")
