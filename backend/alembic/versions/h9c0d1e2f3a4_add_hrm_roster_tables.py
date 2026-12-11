"""add hrm roster shifts role policies and holiday types

Revision ID: h9c0d1e2f3a4
Revises: g8b9c0d1e2f3
Create Date: 2026-12-06 19:52:00.000000
"""

from alembic import op
import sqlalchemy as sa


revision = "h9c0d1e2f3a4"
down_revision = "g8b9c0d1e2f3"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "hrm_shifts",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("restaurant_id", sa.Integer(), nullable=False),
        sa.Column("branch_id", sa.Integer(), nullable=True),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("start_time", sa.Time(), nullable=False),
        sa.Column("end_time", sa.Time(), nullable=False),
        sa.Column("break_minutes", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("color", sa.String(length=30), nullable=False, server_default="#3B82F6"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.ForeignKeyConstraint(["restaurant_id"], ["restaurants.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["branch_id"], ["branches.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_hrm_shifts_restaurant_id", "hrm_shifts", ["restaurant_id"])

    op.create_table(
        "hrm_role_policies",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("restaurant_id", sa.Integer(), nullable=False),
        sa.Column("role_id", sa.Integer(), nullable=False),
        sa.Column("monthly_off_days", sa.Numeric(precision=5, scale=1), nullable=False, server_default="4.0"),
        sa.Column("annual_leave_days", sa.Numeric(precision=5, scale=1), nullable=False, server_default="14.0"),
        sa.Column("default_shift_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.ForeignKeyConstraint(["restaurant_id"], ["restaurants.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["role_id"], ["roles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["default_shift_id"], ["hrm_shifts.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_hrm_role_policies_restaurant_id", "hrm_role_policies", ["restaurant_id"])
    op.create_index("ix_hrm_role_policies_role_id", "hrm_role_policies", ["role_id"])

    op.create_table(
        "hrm_holiday_types",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("restaurant_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("is_paid", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("allow_half_day", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("counts_toward_quota", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("color", sa.String(length=30), nullable=False, server_default="#F59E0B"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.ForeignKeyConstraint(["restaurant_id"], ["restaurants.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_hrm_holiday_types_restaurant_id", "hrm_holiday_types", ["restaurant_id"])

    op.create_table(
        "hrm_roster_entries",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("restaurant_id", sa.Integer(), nullable=False),
        sa.Column("branch_id", sa.Integer(), nullable=True),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("roster_date", sa.Date(), nullable=False),
        sa.Column("entry_kind", sa.String(length=20), nullable=False, server_default="SHIFT"),
        sa.Column("shift_id", sa.Integer(), nullable=True),
        sa.Column("holiday_type_id", sa.Integer(), nullable=True),
        sa.Column("day_portion", sa.String(length=20), nullable=False, server_default="FULL_DAY"),
        sa.Column("notes", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_by_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.ForeignKeyConstraint(["restaurant_id"], ["restaurants.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["branch_id"], ["branches.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["shift_id"], ["hrm_shifts.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["holiday_type_id"], ["hrm_holiday_types.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["created_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_hrm_roster_entries_restaurant_id", "hrm_roster_entries", ["restaurant_id"])
    op.create_index("ix_hrm_roster_entries_user_id", "hrm_roster_entries", ["user_id"])
    op.create_index("ix_hrm_roster_entries_roster_date", "hrm_roster_entries", ["roster_date"])


def downgrade() -> None:
    op.drop_table("hrm_roster_entries")
    op.drop_table("hrm_holiday_types")
    op.drop_table("hrm_role_policies")
    op.drop_table("hrm_shifts")
