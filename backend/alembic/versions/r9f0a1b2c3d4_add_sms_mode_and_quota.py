"""add sms_mode, platform_sms_quota, and platform_sms_used to restaurant_sms_settings

Revision ID: r9f0a1b2c3d4
Revises: q8e9f0a1b2c3
Create Date: 2026-12-29 20:56:00.000000
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "r9f0a1b2c3d4"
down_revision: Union[str, Sequence[str], None] = "q8e9f0a1b2c3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "restaurant_sms_settings",
        sa.Column("sms_mode", sa.String(length=20), server_default="TENANT", nullable=False),
    )
    op.add_column(
        "restaurant_sms_settings",
        sa.Column("platform_sms_quota", sa.Integer(), server_default="0", nullable=False),
    )
    op.add_column(
        "restaurant_sms_settings",
        sa.Column("platform_sms_used", sa.Integer(), server_default="0", nullable=False),
    )


def downgrade() -> None:
    op.drop_column("restaurant_sms_settings", "platform_sms_used")
    op.drop_column("restaurant_sms_settings", "platform_sms_quota")
    op.drop_column("restaurant_sms_settings", "sms_mode")
