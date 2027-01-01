from __future__ import annotations
from datetime import datetime
from typing import TYPE_CHECKING
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base
from app.models.mixins import IntegerPrimaryKeyMixin, SoftDeleteMixin, TimestampMixin

if TYPE_CHECKING:
    from app.models.branch import Branch
    from app.models.pos import Customer
    from app.models.restaurant import Restaurant
    from app.models.user import User


class RestaurantSmsSettings(IntegerPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "restaurant_sms_settings"

    restaurant_id: Mapped[int] = mapped_column(
        ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, unique=True, index=True
    )
    sms_provider: Mapped[str] = mapped_column(String(30), default="TEXTLK", nullable=False)
    sms_mode: Mapped[str] = mapped_column(String(20), default="TENANT", nullable=False)  # TENANT | PLATFORM
    sms_sender_id: Mapped[str] = mapped_column(String(30), default="", nullable=False)
    sms_api_token_encrypted: Mapped[str] = mapped_column(Text, default="", nullable=False)
    allow_platform_sms_fallback: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    platform_sms_quota: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    platform_sms_used: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    restaurant: Mapped[Restaurant] = relationship()


class SmsCampaign(IntegerPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    __tablename__ = "sms_campaigns"

    restaurant_id: Mapped[int] = mapped_column(
        ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    branch_id: Mapped[int] = mapped_column(
        ForeignKey("branches.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    sender_id: Mapped[str] = mapped_column(String(30), default="", nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), default="DRAFT", nullable=False, index=True
    )  # DRAFT | SENDING | SENT | PARTIAL | FAILED

    recipient_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    sent_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    failed_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    created_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    restaurant: Mapped[Restaurant] = relationship()
    branch: Mapped[Branch] = relationship()
    created_by: Mapped[User | None] = relationship()
    recipients: Mapped[list[SmsCampaignRecipient]] = relationship(
        back_populates="campaign", cascade="all, delete-orphan"
    )


class SmsCampaignRecipient(IntegerPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "sms_campaign_recipients"

    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("sms_campaigns.id", ondelete="CASCADE"), nullable=False, index=True
    )
    customer_id: Mapped[int | None] = mapped_column(
        ForeignKey("customers.id", ondelete="SET NULL"), nullable=True, index=True
    )
    customer_name_snapshot: Mapped[str] = mapped_column(String(150), nullable=False)
    phone_snapshot: Mapped[str] = mapped_column(String(50), nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), default="PENDING", nullable=False, index=True
    )  # PENDING | SENT | FAILED
    provider_message_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    error_message: Mapped[str | None] = mapped_column(String(500), nullable=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    campaign: Mapped[SmsCampaign] = relationship(back_populates="recipients")
    customer: Mapped[Customer | None] = relationship()
