"""add product modifier groups, options, and order item modifiers

Revision ID: o6c7d8e9f0a1
Revises: n5b6c7d8e9f0
Create Date: 2026-12-26 11:15:00.000000
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "o6c7d8e9f0a1"
down_revision: Union[str, Sequence[str], None] = "n5b6c7d8e9f0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "modifier_groups",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("restaurant_id", sa.Integer(), nullable=False),
        sa.Column("branch_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("selection_type", sa.String(length=20), server_default="MULTIPLE", nullable=False),
        sa.Column("min_select", sa.Integer(), server_default="0", nullable=False),
        sa.Column("max_select", sa.Integer(), nullable=True),
        sa.Column("sort_order", sa.Integer(), server_default="0", nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default="true", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("is_deleted", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["branch_id"], ["branches.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["restaurant_id"], ["restaurants.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_modifier_groups_restaurant_id", "modifier_groups", ["restaurant_id"])
    op.create_index("ix_modifier_groups_branch_id", "modifier_groups", ["branch_id"])

    op.create_table(
        "modifier_options",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("modifier_group_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("price_delta", sa.Numeric(12, 2), server_default="0.00", nullable=False),
        sa.Column("inventory_item_id", sa.Integer(), nullable=True),
        sa.Column("uom_id", sa.Integer(), nullable=True),
        sa.Column("quantity", sa.Numeric(12, 3), nullable=True),
        sa.Column("wastage_factor_percent", sa.Numeric(6, 2), server_default="0.00", nullable=False),
        sa.Column("sort_order", sa.Integer(), server_default="0", nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default="true", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("is_deleted", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["inventory_item_id"], ["inventory_items.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["modifier_group_id"], ["modifier_groups.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["uom_id"], ["units_of_measure.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_modifier_options_modifier_group_id", "modifier_options", ["modifier_group_id"])
    op.create_index("ix_modifier_options_inventory_item_id", "modifier_options", ["inventory_item_id"])

    op.create_table(
        "product_modifier_groups",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("product_id", sa.Integer(), nullable=False),
        sa.Column("modifier_group_id", sa.Integer(), nullable=False),
        sa.Column("sort_order", sa.Integer(), server_default="0", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["modifier_group_id"], ["modifier_groups.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["product_id"], ["products.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("product_id", "modifier_group_id", name="uq_product_modifier_group"),
    )
    op.create_index("ix_product_modifier_groups_product_id", "product_modifier_groups", ["product_id"])
    op.create_index("ix_product_modifier_groups_modifier_group_id", "product_modifier_groups", ["modifier_group_id"])

    op.create_table(
        "pos_order_item_modifiers",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("order_item_id", sa.Integer(), nullable=False),
        sa.Column("modifier_option_id", sa.Integer(), nullable=True),
        sa.Column("modifier_group_name_snapshot", sa.String(length=120), nullable=False),
        sa.Column("modifier_name_snapshot", sa.String(length=120), nullable=False),
        sa.Column("unit_price_snapshot", sa.Numeric(12, 2), server_default="0.00", nullable=False),
        sa.Column("quantity", sa.Integer(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("is_deleted", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["modifier_option_id"], ["modifier_options.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["order_item_id"], ["pos_order_items.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_pos_order_item_modifiers_order_item_id", "pos_order_item_modifiers", ["order_item_id"])
    op.create_index("ix_pos_order_item_modifiers_modifier_option_id", "pos_order_item_modifiers", ["modifier_option_id"])


def downgrade() -> None:
    op.drop_index("ix_pos_order_item_modifiers_modifier_option_id", table_name="pos_order_item_modifiers")
    op.drop_index("ix_pos_order_item_modifiers_order_item_id", table_name="pos_order_item_modifiers")
    op.drop_table("pos_order_item_modifiers")

    op.drop_index("ix_product_modifier_groups_modifier_group_id", table_name="product_modifier_groups")
    op.drop_index("ix_product_modifier_groups_product_id", table_name="product_modifier_groups")
    op.drop_table("product_modifier_groups")

    op.drop_index("ix_modifier_options_inventory_item_id", table_name="modifier_options")
    op.drop_index("ix_modifier_options_modifier_group_id", table_name="modifier_options")
    op.drop_table("modifier_options")

    op.drop_index("ix_modifier_groups_branch_id", table_name="modifier_groups")
    op.drop_index("ix_modifier_groups_restaurant_id", table_name="modifier_groups")
    op.drop_table("modifier_groups")
