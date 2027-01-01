"""add_hrm_role_leave_quotas

Revision ID: l3f4a5b6c7d8
Revises: k2e3f4a5b6c7
Create Date: 2026-12-22 21:52:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "l3f4a5b6c7d8"
down_revision: Union[str, None] = "k2e3f4a5b6c7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "hrm_role_policies",
        sa.Column("grace_minutes", sa.Integer(), nullable=False, server_default="10"),
    )
    op.add_column(
        "hrm_role_policies",
        sa.Column("max_weekly_hours", sa.Numeric(5, 1), nullable=False, server_default="48.0"),
    )
    op.add_column(
        "hrm_role_policies",
        sa.Column("overtime_eligible", sa.Boolean(), nullable=False, server_default=sa.text("true")),
    )

    op.create_table(
        "hrm_role_leave_quotas",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("restaurant_id", sa.Integer(), nullable=False),
        sa.Column("role_id", sa.Integer(), nullable=False),
        sa.Column("holiday_type_id", sa.Integer(), nullable=False),
        sa.Column("monthly_allowance", sa.Numeric(5, 1), nullable=False, server_default="0.0"),
        sa.Column("annual_allowance", sa.Numeric(5, 1), nullable=False, server_default="0.0"),
        sa.Column("max_consecutive_days", sa.Integer(), nullable=True),
        sa.Column("notes", sa.String(length=250), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["restaurant_id"], ["restaurants.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["role_id"], ["roles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["holiday_type_id"], ["hrm_holiday_types.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("restaurant_id", "role_id", "holiday_type_id", name="uq_hrm_role_holiday_quota"),
    )
    op.create_index(op.f("ix_hrm_role_leave_quotas_restaurant_id"), "hrm_role_leave_quotas", ["restaurant_id"], unique=False)
    op.create_index(op.f("ix_hrm_role_leave_quotas_role_id"), "hrm_role_leave_quotas", ["role_id"], unique=False)
    op.create_index(op.f("ix_hrm_role_leave_quotas_holiday_type_id"), "hrm_role_leave_quotas", ["holiday_type_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_hrm_role_leave_quotas_holiday_type_id"), table_name="hrm_role_leave_quotas")
    op.drop_index(op.f("ix_hrm_role_leave_quotas_role_id"), table_name="hrm_role_leave_quotas")
    op.drop_index(op.f("ix_hrm_role_leave_quotas_restaurant_id"), table_name="hrm_role_leave_quotas")
    op.drop_table("hrm_role_leave_quotas")
    op.drop_column("hrm_role_policies", "overtime_eligible")
    op.drop_column("hrm_role_policies", "max_weekly_hours")
    op.drop_column("hrm_role_policies", "grace_minutes")
