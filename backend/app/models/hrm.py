from datetime import date, time
from decimal import Decimal
from sqlalchemy import Boolean, Date, ForeignKey, Integer, Numeric, String, Text, Time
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

    role = relationship("Role")
    default_shift = relationship("HrmShift")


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
