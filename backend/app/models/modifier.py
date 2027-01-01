from __future__ import annotations
from decimal import Decimal
from typing import TYPE_CHECKING
from sqlalchemy import (
    Boolean,
    ForeignKey,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base
from app.models.mixins import IntegerPrimaryKeyMixin, SoftDeleteMixin, TimestampMixin

if TYPE_CHECKING:
    from app.models.branch import Branch
    from app.models.inventory import InventoryItem, UnitOfMeasure
    from app.models.pos import PosOrderItem
    from app.models.product import Product
    from app.models.restaurant import Restaurant


class ModifierGroup(IntegerPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    __tablename__ = "modifier_groups"

    restaurant_id: Mapped[int] = mapped_column(
        ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    branch_id: Mapped[int] = mapped_column(
        ForeignKey("branches.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    selection_type: Mapped[str] = mapped_column(
        String(20), default="MULTIPLE", nullable=False
    )  # SINGLE | MULTIPLE
    min_select: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    max_select: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    restaurant: Mapped[Restaurant] = relationship()
    branch: Mapped[Branch] = relationship()
    options: Mapped[list[ModifierOption]] = relationship(
        back_populates="group",
        cascade="all, delete-orphan",
        order_by="ModifierOption.sort_order.asc(), ModifierOption.id.asc()",
    )
    product_links: Mapped[list[ProductModifierGroup]] = relationship(
        back_populates="modifier_group", cascade="all, delete-orphan"
    )


class ModifierOption(IntegerPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    __tablename__ = "modifier_options"

    modifier_group_id: Mapped[int] = mapped_column(
        ForeignKey("modifier_groups.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    price_delta: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), default=Decimal("0.00"), nullable=False
    )
    inventory_item_id: Mapped[int | None] = mapped_column(
        ForeignKey("inventory_items.id", ondelete="SET NULL"), nullable=True, index=True
    )
    uom_id: Mapped[int | None] = mapped_column(
        ForeignKey("units_of_measure.id", ondelete="SET NULL"), nullable=True
    )
    quantity: Mapped[Decimal | None] = mapped_column(Numeric(12, 3), nullable=True)
    wastage_factor_percent: Mapped[Decimal] = mapped_column(
        Numeric(6, 2), default=Decimal("0.00"), nullable=False
    )
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    group: Mapped[ModifierGroup] = relationship(back_populates="options")
    inventory_item: Mapped[InventoryItem | None] = relationship()
    uom: Mapped[UnitOfMeasure | None] = relationship()


class ProductModifierGroup(IntegerPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "product_modifier_groups"
    __table_args__ = (
        UniqueConstraint("product_id", "modifier_group_id", name="uq_product_modifier_group"),
    )

    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True
    )
    modifier_group_id: Mapped[int] = mapped_column(
        ForeignKey("modifier_groups.id", ondelete="CASCADE"), nullable=False, index=True
    )
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    product: Mapped[Product] = relationship(back_populates="modifier_group_links")
    modifier_group: Mapped[ModifierGroup] = relationship(back_populates="product_links")


class PosOrderItemModifier(IntegerPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    __tablename__ = "pos_order_item_modifiers"

    order_item_id: Mapped[int] = mapped_column(
        ForeignKey("pos_order_items.id", ondelete="CASCADE"), nullable=False, index=True
    )
    modifier_option_id: Mapped[int | None] = mapped_column(
        ForeignKey("modifier_options.id", ondelete="SET NULL"), nullable=True, index=True
    )
    modifier_group_name_snapshot: Mapped[str] = mapped_column(String(120), nullable=False)
    modifier_name_snapshot: Mapped[str] = mapped_column(String(120), nullable=False)
    unit_price_snapshot: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), default=Decimal("0.00"), nullable=False
    )
    quantity: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    order_item: Mapped[PosOrderItem] = relationship(back_populates="modifiers")
    modifier_option: Mapped[ModifierOption | None] = relationship()
