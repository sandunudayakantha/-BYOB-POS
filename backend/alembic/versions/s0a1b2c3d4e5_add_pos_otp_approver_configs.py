"""add pos_otp_approver_configs and nullable approver snapshots on discount_approval_requests

Revision ID: s0a1b2c3d4e5
Revises: r9f0a1b2c3d4
Create Date: 2026-12-31 14:04:00.000000
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "s0a1b2c3d4e5"
down_revision: Union[str, Sequence[str], None] = "r9f0a1b2c3d4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "pos_otp_approver_configs",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("restaurant_id", sa.Integer(), nullable=False),
        sa.Column("branch_id", sa.Integer(), nullable=False),
        sa.Column("target_type", sa.String(length=20), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("label", sa.String(length=120), nullable=False),
        sa.Column("phone", sa.String(length=50), nullable=True),
        sa.Column("allow_discount", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("allow_void", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("allow_reduce_printed", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("is_deleted", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["restaurant_id"], ["restaurants.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["branch_id"], ["branches.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_pos_otp_approver_configs_restaurant_id", "pos_otp_approver_configs", ["restaurant_id"])
    op.create_index("ix_pos_otp_approver_configs_branch_id", "pos_otp_approver_configs", ["branch_id"])
    op.create_index("ix_pos_otp_approver_configs_user_id", "pos_otp_approver_configs", ["user_id"])

    op.alter_column("discount_approval_requests", "approver_user_id", existing_type=sa.Integer(), nullable=True)
    op.add_column(
        "discount_approval_requests",
        sa.Column("approver_label_snapshot", sa.String(length=150), server_default="", nullable=True),
    )
    op.add_column(
        "discount_approval_requests",
        sa.Column("approver_phone_snapshot", sa.String(length=50), server_default="", nullable=True),
    )


def downgrade() -> None:
    op.drop_column("discount_approval_requests", "approver_phone_snapshot")
    op.drop_column("discount_approval_requests", "approver_label_snapshot")
    op.alter_column("discount_approval_requests", "approver_user_id", existing_type=sa.Integer(), nullable=False)
    op.drop_index("ix_pos_otp_approver_configs_user_id", table_name="pos_otp_approver_configs")
    op.drop_index("ix_pos_otp_approver_configs_branch_id", table_name="pos_otp_approver_configs")
    op.drop_index("ix_pos_otp_approver_configs_restaurant_id", table_name="pos_otp_approver_configs")
    op.drop_table("pos_otp_approver_configs")
