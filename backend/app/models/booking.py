from datetime import date, time
from decimal import Decimal
from sqlalchemy import Boolean, Date, ForeignKey, Integer, JSON, Numeric, String, Text, Time
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.mixins import IntegerPrimaryKeyMixin, SoftDeleteMixin, TimestampMixin


class VenueSpace(IntegerPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    __tablename__ = "venue_spaces"

    restaurant_id: Mapped[int] = mapped_column(
        ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    branch_id: Mapped[int] = mapped_column(
        ForeignKey("branches.id", ondelete="CASCADE"), nullable=False, index=True
    )
    parent_id: Mapped[int | None] = mapped_column(
        ForeignKey("venue_spaces.id", name="fk_venue_spaces_parent_id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    space_type: Mapped[str] = mapped_column(String(30), default="VIP_ROOM", nullable=False)  # FLOOR | AREA | ROOM | VIP_ROOM | TABLE | OUTDOOR | LOUNGE
    capacity: Mapped[int] = mapped_column(Integer, default=4, nullable=False)
    condition: Mapped[str] = mapped_column(String(20), default="AC", nullable=False)  # AC | NON_AC
    features: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)  # e.g. ["TV", "Karaoke", "Shisha"]
    images: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)  # list of safe image URLs
    minimum_spend: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    branch = relationship("Branch")
    bookings: Mapped[list["VenueBooking"]] = relationship(back_populates="space")


class VenueBooking(IntegerPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    __tablename__ = "venue_bookings"

    booking_code: Mapped[str] = mapped_column(String(30), unique=True, nullable=False, index=True)
    restaurant_id: Mapped[int] = mapped_column(
        ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    branch_id: Mapped[int] = mapped_column(
        ForeignKey("branches.id", ondelete="CASCADE"), nullable=False, index=True
    )
    space_id: Mapped[int] = mapped_column(
        ForeignKey("venue_spaces.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    customer_id: Mapped[int | None] = mapped_column(
        ForeignKey("customers.id", ondelete="SET NULL"), nullable=True, index=True
    )
    customer_name: Mapped[str] = mapped_column(String(150), nullable=False)
    customer_phone: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    guest_count: Mapped[int] = mapped_column(Integer, default=2, nullable=False)
    booking_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), default="CONFIRMED", nullable=False, index=True
    )  # CONFIRMED | CHECKED_IN | COMPLETED | CANCELLED | NO_SHOW
    advance_paid: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    advance_payment_method: Mapped[str | None] = mapped_column(String(30), nullable=True)  # CASH | CARD | BANK_TRANSFER
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    space: Mapped[VenueSpace] = relationship(back_populates="bookings")
    customer = relationship("Customer")
    created_by = relationship("User")


class VenueSpaceOption(IntegerPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    __tablename__ = "venue_space_options"

    restaurant_id: Mapped[int] = mapped_column(
        ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    option_type: Mapped[str] = mapped_column(String(20), nullable=False, index=True)  # CONDITION | FUNCTION
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
