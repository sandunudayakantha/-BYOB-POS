"""add_hrm_monthly_planning_and_swaps

Revision ID: m4a5b6c7d8e9
Revises: l3f4a5b6c7d8
Create Date: 2026-12-22 22:11:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "m4a5b6c7d8e9"
down_revision: Union[str, None] = "l3f4a5b6c7d8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "hrm_monthly_rosters",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("restaurant_id", sa.Integer(), nullable=False),
        sa.Column("branch_id", sa.Integer(), nullable=True),
        sa.Column("month_year", sa.String(length=7), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="DRAFT"),
        sa.Column("submission_deadline", sa.Date(), nullable=True),
        sa.Column("opened_at", sa.Date(), nullable=True),
        sa.Column("published_at", sa.Date(), nullable=True),
        sa.Column("published_by_id", sa.Integer(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["restaurant_id"], ["restaurants.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["branch_id"], ["branches.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["published_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("restaurant_id", "branch_id", "month_year", name="uq_hrm_monthly_roster_scope"),
    )
    op.create_index(op.f("ix_hrm_monthly_rosters_restaurant_id"), "hrm_monthly_rosters", ["restaurant_id"], unique=False)
    op.create_index(op.f("ix_hrm_monthly_rosters_branch_id"), "hrm_monthly_rosters", ["branch_id"], unique=False)
    op.create_index(op.f("ix_hrm_monthly_rosters_month_year"), "hrm_monthly_rosters", ["month_year"], unique=False)

    op.create_table(
        "hrm_staffing_requirements",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("restaurant_id", sa.Integer(), nullable=False),
        sa.Column("branch_id", sa.Integer(), nullable=True),
        sa.Column("role_id", sa.Integer(), nullable=False),
        sa.Column("shift_id", sa.Integer(), nullable=False),
        sa.Column("day_of_week", sa.Integer(), nullable=True),
        sa.Column("specific_date", sa.Date(), nullable=True),
        sa.Column("required_count", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["restaurant_id"], ["restaurants.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["branch_id"], ["branches.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["role_id"], ["roles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["shift_id"], ["hrm_shifts.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_hrm_staffing_requirements_restaurant_id"), "hrm_staffing_requirements", ["restaurant_id"], unique=False)
    op.create_index(op.f("ix_hrm_staffing_requirements_branch_id"), "hrm_staffing_requirements", ["branch_id"], unique=False)
    op.create_index(op.f("ix_hrm_staffing_requirements_role_id"), "hrm_staffing_requirements", ["role_id"], unique=False)
    op.create_index(op.f("ix_hrm_staffing_requirements_shift_id"), "hrm_staffing_requirements", ["shift_id"], unique=False)
    op.create_index(op.f("ix_hrm_staffing_requirements_specific_date"), "hrm_staffing_requirements", ["specific_date"], unique=False)

    op.create_table(
        "hrm_roster_requests",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("restaurant_id", sa.Integer(), nullable=False),
        sa.Column("monthly_roster_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("roster_date", sa.Date(), nullable=False),
        sa.Column("request_kind", sa.String(length=20), nullable=False, server_default="OFF"),
        sa.Column("holiday_type_id", sa.Integer(), nullable=True),
        sa.Column("shift_id", sa.Integer(), nullable=True),
        sa.Column("day_portion", sa.String(length=20), nullable=False, server_default="FULL_DAY"),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="PENDING"),
        sa.Column("notes", sa.Text(), nullable=False, server_default=""),
        sa.Column("reviewed_by_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["restaurant_id"], ["restaurants.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["monthly_roster_id"], ["hrm_monthly_rosters.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["holiday_type_id"], ["hrm_holiday_types.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["shift_id"], ["hrm_shifts.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["reviewed_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_hrm_roster_requests_restaurant_id"), "hrm_roster_requests", ["restaurant_id"], unique=False)
    op.create_index(op.f("ix_hrm_roster_requests_monthly_roster_id"), "hrm_roster_requests", ["monthly_roster_id"], unique=False)
    op.create_index(op.f("ix_hrm_roster_requests_user_id"), "hrm_roster_requests", ["user_id"], unique=False)
    op.create_index(op.f("ix_hrm_roster_requests_roster_date"), "hrm_roster_requests", ["roster_date"], unique=False)

    op.create_table(
        "hrm_off_swap_requests",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("restaurant_id", sa.Integer(), nullable=False),
        sa.Column("branch_id", sa.Integer(), nullable=True),
        sa.Column("role_id", sa.Integer(), nullable=False),
        sa.Column("requester_user_id", sa.Integer(), nullable=False),
        sa.Column("requester_date", sa.Date(), nullable=False),
        sa.Column("target_user_id", sa.Integer(), nullable=False),
        sa.Column("target_date", sa.Date(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="PENDING_PEER"),
        sa.Column("reason", sa.Text(), nullable=False, server_default=""),
        sa.Column("admin_note", sa.Text(), nullable=False, server_default=""),
        sa.Column("reviewed_by_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["restaurant_id"], ["restaurants.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["branch_id"], ["branches.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["role_id"], ["roles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["requester_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["target_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reviewed_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_hrm_off_swap_requests_restaurant_id"), "hrm_off_swap_requests", ["restaurant_id"], unique=False)
    op.create_index(op.f("ix_hrm_off_swap_requests_branch_id"), "hrm_off_swap_requests", ["branch_id"], unique=False)
    op.create_index(op.f("ix_hrm_off_swap_requests_role_id"), "hrm_off_swap_requests", ["role_id"], unique=False)
    op.create_index(op.f("ix_hrm_off_swap_requests_requester_user_id"), "hrm_off_swap_requests", ["requester_user_id"], unique=False)
    op.create_index(op.f("ix_hrm_off_swap_requests_target_user_id"), "hrm_off_swap_requests", ["target_user_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_hrm_off_swap_requests_target_user_id"), table_name="hrm_off_swap_requests")
    op.drop_index(op.f("ix_hrm_off_swap_requests_requester_user_id"), table_name="hrm_off_swap_requests")
    op.drop_index(op.f("ix_hrm_off_swap_requests_role_id"), table_name="hrm_off_swap_requests")
    op.drop_index(op.f("ix_hrm_off_swap_requests_branch_id"), table_name="hrm_off_swap_requests")
    op.drop_index(op.f("ix_hrm_off_swap_requests_restaurant_id"), table_name="hrm_off_swap_requests")
    op.drop_table("hrm_off_swap_requests")
    op.drop_index(op.f("ix_hrm_roster_requests_roster_date"), table_name="hrm_roster_requests")
    op.drop_index(op.f("ix_hrm_roster_requests_user_id"), table_name="hrm_roster_requests")
    op.drop_index(op.f("ix_hrm_roster_requests_monthly_roster_id"), table_name="hrm_roster_requests")
    op.drop_index(op.f("ix_hrm_roster_requests_restaurant_id"), table_name="hrm_roster_requests")
    op.drop_table("hrm_roster_requests")
    op.drop_index(op.f("ix_hrm_staffing_requirements_specific_date"), table_name="hrm_staffing_requirements")
    op.drop_index(op.f("ix_hrm_staffing_requirements_shift_id"), table_name="hrm_staffing_requirements")
    op.drop_index(op.f("ix_hrm_staffing_requirements_role_id"), table_name="hrm_staffing_requirements")
    op.drop_index(op.f("ix_hrm_staffing_requirements_branch_id"), table_name="hrm_staffing_requirements")
    op.drop_index(op.f("ix_hrm_staffing_requirements_restaurant_id"), table_name="hrm_staffing_requirements")
    op.drop_table("hrm_staffing_requirements")
    op.drop_index(op.f("ix_hrm_monthly_rosters_month_year"), table_name="hrm_monthly_rosters")
    op.drop_index(op.f("ix_hrm_monthly_rosters_branch_id"), table_name="hrm_monthly_rosters")
    op.drop_index(op.f("ix_hrm_monthly_rosters_restaurant_id"), table_name="hrm_monthly_rosters")
    op.drop_table("hrm_monthly_rosters")
