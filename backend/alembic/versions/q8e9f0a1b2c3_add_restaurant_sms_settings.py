"""add restaurant_sms_settings table for hybrid multi-tenant SMS

Revision ID: q8e9f0a1b2c3
Revises: p7d8e9f0a1b2
Create Date: 2026-12-29 20:36:00.000000
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "q8e9f0a1b2c3"
down_revision: Union[str, Sequence[str], None] = "p7d8e9f0a1b2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "restaurant_sms_settings",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("restaurant_id", sa.Integer(), nullable=False),
        sa.Column("sms_provider", sa.String(length=30), server_default="TEXTLK", nullable=False),
        sa.Column("sms_sender_id", sa.String(length=30), server_default="", nullable=False),
        sa.Column("sms_api_token_encrypted", sa.Text(), server_default="", nullable=False),
        sa.Column("allow_platform_sms_fallback", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["restaurant_id"], ["restaurants.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("restaurant_id", name="uq_restaurant_sms_settings_restaurant_id"),
    )
    op.create_index("ix_restaurant_sms_settings_restaurant_id", "restaurant_sms_settings", ["restaurant_id"])


def downgrade() -> None:
    op.drop_index("ix_restaurant_sms_settings_restaurant_id", table_name="restaurant_sms_settings")
    op.drop_table("restaurant_sms_settings")
