"""add sms campaigns and recipients tables

Revision ID: p7d8e9f0a1b2
Revises: o6c7d8e9f0a1
Create Date: 2026-12-29 13:22:00.000000
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "p7d8e9f0a1b2"
down_revision: Union[str, Sequence[str], None] = "o6c7d8e9f0a1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "sms_campaigns",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("restaurant_id", sa.Integer(), nullable=False),
        sa.Column("branch_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("sender_id", sa.String(length=30), server_default="", nullable=False),
        sa.Column("status", sa.String(length=20), server_default="DRAFT", nullable=False),
        sa.Column("recipient_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("sent_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("failed_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("created_by_id", sa.Integer(), nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("is_deleted", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["branch_id"], ["branches.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["created_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["restaurant_id"], ["restaurants.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_sms_campaigns_restaurant_id", "sms_campaigns", ["restaurant_id"])
    op.create_index("ix_sms_campaigns_branch_id", "sms_campaigns", ["branch_id"])
    op.create_index("ix_sms_campaigns_status", "sms_campaigns", ["status"])

    op.create_table(
        "sms_campaign_recipients",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("campaign_id", sa.Integer(), nullable=False),
        sa.Column("customer_id", sa.Integer(), nullable=True),
        sa.Column("customer_name_snapshot", sa.String(length=150), nullable=False),
        sa.Column("phone_snapshot", sa.String(length=50), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="PENDING", nullable=False),
        sa.Column("provider_message_id", sa.String(length=100), nullable=True),
        sa.Column("error_message", sa.String(length=500), nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["campaign_id"], ["sms_campaigns.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["customer_id"], ["customers.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_sms_campaign_recipients_campaign_id", "sms_campaign_recipients", ["campaign_id"])
    op.create_index("ix_sms_campaign_recipients_customer_id", "sms_campaign_recipients", ["customer_id"])
    op.create_index("ix_sms_campaign_recipients_status", "sms_campaign_recipients", ["status"])


def downgrade() -> None:
    op.drop_index("ix_sms_campaign_recipients_status", table_name="sms_campaign_recipients")
    op.drop_index("ix_sms_campaign_recipients_customer_id", table_name="sms_campaign_recipients")
    op.drop_index("ix_sms_campaign_recipients_campaign_id", table_name="sms_campaign_recipients")
    op.drop_table("sms_campaign_recipients")

    op.drop_index("ix_sms_campaigns_status", table_name="sms_campaigns")
    op.drop_index("ix_sms_campaigns_branch_id", table_name="sms_campaigns")
    op.drop_index("ix_sms_campaigns_restaurant_id", table_name="sms_campaigns")
    op.drop_table("sms_campaigns")
