from datetime import date, time
from decimal import Decimal
from sqlalchemy import Boolean, Date, ForeignKey, Integer, JSON, Numeric, String, Text, Time, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.mixins import IntegerPrimaryKeyMixin, SoftDeleteMixin, TimestampMixin


class HrmShift(IntegerPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    __tablename__ = "hrm_shifts"

    restaurant_id: Mapped[int] = mapped_column(
        ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    branch_id: Mapped[int | None] = mapped_column(
        ForeignKey("branches.id", ondelete="SET NULL"), nullable=True, index=True
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    time_segments: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    break_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    color: Mapped[str] = mapped_column(String(30), default="#3B82F6", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class HrmRolePolicy(IntegerPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    __tablename__ = "hrm_role_policies"

    restaurant_id: Mapped[int] = mapped_column(
        ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    role_id: Mapped[int] = mapped_column(
        ForeignKey("roles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    monthly_off_days: Mapped[Decimal] = mapped_column(
        Numeric(5, 1), default=Decimal("4.0"), nullable=False
    )
    annual_leave_days: Mapped[Decimal] = mapped_column(
        Numeric(5, 1), default=Decimal("14.0"), nullable=False
    )
    default_shift_id: Mapped[int | None] = mapped_column(
        ForeignKey("hrm_shifts.id", ondelete="SET NULL"), nullable=True
    )
    grace_minutes: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    max_weekly_hours: Mapped[Decimal] = mapped_column(
        Numeric(5, 1), default=Decimal("48.0"), nullable=False
    )
    overtime_eligible: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    role = relationship("Role")
    default_shift = relationship("HrmShift")


class HrmRoleLeaveQuota(IntegerPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    """Per-role allowance for each holiday/off-day type (extensible HRM rules)."""
    __tablename__ = "hrm_role_leave_quotas"
    __table_args__ = (
        UniqueConstraint("restaurant_id", "role_id", "holiday_type_id", name="uq_hrm_role_holiday_quota"),
    )

    restaurant_id: Mapped[int] = mapped_column(
        ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    role_id: Mapped[int] = mapped_column(
        ForeignKey("roles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    holiday_type_id: Mapped[int] = mapped_column(
        ForeignKey("hrm_holiday_types.id", ondelete="CASCADE"), nullable=False, index=True
    )
    monthly_allowance: Mapped[Decimal] = mapped_column(
        Numeric(5, 1), default=Decimal("0.0"), nullable=False
    )
    annual_allowance: Mapped[Decimal] = mapped_column(
        Numeric(5, 1), default=Decimal("0.0"), nullable=False
    )
    max_consecutive_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    notes: Mapped[str] = mapped_column(String(250), default="", nullable=False)

    role = relationship("Role")
    holiday_type = relationship("HrmHolidayType")


class HrmHolidayType(IntegerPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    __tablename__ = "hrm_holiday_types"

    restaurant_id: Mapped[int] = mapped_column(
        ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    is_paid: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    allow_half_day: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    counts_toward_quota: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    color: Mapped[str] = mapped_column(String(30), default="#F59E0B", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class HrmRosterEntry(IntegerPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    __tablename__ = "hrm_roster_entries"

    restaurant_id: Mapped[int] = mapped_column(
        ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    branch_id: Mapped[int | None] = mapped_column(
        ForeignKey("branches.id", ondelete="SET NULL"), nullable=True, index=True
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    roster_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    entry_kind: Mapped[str] = mapped_column(String(20), default="SHIFT", nullable=False)  # SHIFT | OFF
    shift_id: Mapped[int | None] = mapped_column(
        ForeignKey("hrm_shifts.id", ondelete="SET NULL"), nullable=True
    )
    holiday_type_id: Mapped[int | None] = mapped_column(
        ForeignKey("hrm_holiday_types.id", ondelete="SET NULL"), nullable=True
    )
    day_portion: Mapped[str] = mapped_column(
        String(20), default="FULL_DAY", nullable=False
    )  # FULL_DAY | HALF_DAY_AM | HALF_DAY_PM
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    user = relationship("User", foreign_keys=[user_id])
    shift = relationship("HrmShift")
    holiday_type = relationship("HrmHolidayType")


class HrmMonthlyRoster(IntegerPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    """Controls the monthly roster lifecycle: DRAFT -> OPEN -> LOCKED -> PUBLISHED."""
    __tablename__ = "hrm_monthly_rosters"
    __table_args__ = (
        UniqueConstraint("restaurant_id", "branch_id", "month_year", name="uq_hrm_monthly_roster_scope"),
    )

    restaurant_id: Mapped[int] = mapped_column(
        ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    branch_id: Mapped[int | None] = mapped_column(
        ForeignKey("branches.id", ondelete="SET NULL"), nullable=True, index=True
    )
    month_year: Mapped[str] = mapped_column(String(7), nullable=False, index=True)  # YYYY-MM
    status: Mapped[str] = mapped_column(
        String(20), default="DRAFT", nullable=False
    )  # DRAFT | OPEN | LOCKED | PUBLISHED
    submission_deadline: Mapped[date | None] = mapped_column(Date, nullable=True)
    opened_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    published_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    published_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)


class HrmStaffingRequirement(IntegerPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    """Defines how many workers of a role are required for a shift on a weekday or specific date."""
    __tablename__ = "hrm_staffing_requirements"

    restaurant_id: Mapped[int] = mapped_column(
        ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    branch_id: Mapped[int | None] = mapped_column(
        ForeignKey("branches.id", ondelete="SET NULL"), nullable=True, index=True
    )
    role_id: Mapped[int] = mapped_column(
        ForeignKey("roles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    shift_id: Mapped[int] = mapped_column(
        ForeignKey("hrm_shifts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    day_of_week: Mapped[int | None] = mapped_column(Integer, nullable=True)  # 0=Mon .. 6=Sun
    specific_date: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    required_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    role = relationship("Role")
    shift = relationship("HrmShift")


class HrmRosterRequest(IntegerPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    """Staff self-service OFF or PREFERRED_SHIFT request for an OPEN monthly roster."""
    __tablename__ = "hrm_roster_requests"

    restaurant_id: Mapped[int] = mapped_column(
        ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    monthly_roster_id: Mapped[int] = mapped_column(
        ForeignKey("hrm_monthly_rosters.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    roster_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    request_kind: Mapped[str] = mapped_column(
        String(20), default="OFF", nullable=False
    )  # OFF | PREFERRED_SHIFT
    holiday_type_id: Mapped[int | None] = mapped_column(
        ForeignKey("hrm_holiday_types.id", ondelete="SET NULL"), nullable=True
    )
    shift_id: Mapped[int | None] = mapped_column(
        ForeignKey("hrm_shifts.id", ondelete="SET NULL"), nullable=True
    )
    day_portion: Mapped[str] = mapped_column(
        String(20), default="FULL_DAY", nullable=False
    )  # FULL_DAY | HALF_DAY_AM | HALF_DAY_PM
    status: Mapped[str] = mapped_column(
        String(20), default="PENDING", nullable=False
    )  # PENDING | APPROVED | REJECTED
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    reviewed_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    user = relationship("User", foreign_keys=[user_id])
    holiday_type = relationship("HrmHolidayType")
    shift = relationship("HrmShift")


class HrmOffSwapRequest(IntegerPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    """Mutual off-day swap between two staff members sharing the same role."""
    __tablename__ = "hrm_off_swap_requests"

    restaurant_id: Mapped[int] = mapped_column(
        ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    branch_id: Mapped[int | None] = mapped_column(
        ForeignKey("branches.id", ondelete="SET NULL"), nullable=True, index=True
    )
    role_id: Mapped[int] = mapped_column(
        ForeignKey("roles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    requester_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    requester_date: Mapped[date] = mapped_column(Date, nullable=False)
    target_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    target_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), default="PENDING_PEER", nullable=False
    )  # PENDING_PEER | PENDING_ADMIN | APPROVED | REJECTED | CANCELLED
    reason: Mapped[str] = mapped_column(Text, default="", nullable=False)
    admin_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    reviewed_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    role = relationship("Role")
    requester_user = relationship("User", foreign_keys=[requester_user_id])
    target_user = relationship("User", foreign_keys=[target_user_id])
