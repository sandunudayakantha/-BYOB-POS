"""add pos, print routing, customers, discount approvals, and user phone

Revision ID: e8a4b2c9d1f0
Revises: d7f3a1b8e2c4
Create Date: 2026-11-28 13:20:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'e8a4b2c9d1f0'
down_revision: Union[str, Sequence[str], None] = 'd7f3a1b8e2c4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add phone to users
    op.add_column('users', sa.Column('phone', sa.String(length=50), nullable=True))
    op.create_index('ix_users_phone', 'users', ['phone'])

    # Add print_station to categories and products
    op.add_column('categories', sa.Column('print_station', sa.String(length=40), nullable=True))
    op.add_column('products', sa.Column('print_station', sa.String(length=40), nullable=True))

    # customers
    op.create_table(
        'customers',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('restaurant_id', sa.Integer(), nullable=False),
        sa.Column('branch_id', sa.Integer(), nullable=True),
        sa.Column('name', sa.String(length=150), nullable=False),
        sa.Column('phone', sa.String(length=50), nullable=False),
        sa.Column('notes', sa.String(length=300), nullable=True),
        sa.Column('sms_opt_in', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('is_deleted', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.ForeignKeyConstraint(['restaurant_id'], ['restaurants.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['branch_id'], ['branches.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_customers_restaurant_id', 'customers', ['restaurant_id'])
    op.create_index('ix_customers_branch_id', 'customers', ['branch_id'])
    op.create_index('ix_customers_phone', 'customers', ['phone'])

    # print_stations
    op.create_table(
        'print_stations',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('restaurant_id', sa.Integer(), nullable=False),
        sa.Column('branch_id', sa.Integer(), nullable=False),
        sa.Column('code', sa.String(length=40), nullable=False),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('description', sa.String(length=250), nullable=True),
        sa.Column('is_default', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('is_deleted', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.ForeignKeyConstraint(['restaurant_id'], ['restaurants.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['branch_id'], ['branches.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_print_stations_restaurant_id', 'print_stations', ['restaurant_id'])
    op.create_index('ix_print_stations_branch_id', 'print_stations', ['branch_id'])
    op.create_index('ix_print_stations_code', 'print_stations', ['code'])

    # pos_orders
    op.create_table(
        'pos_orders',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('order_number', sa.String(length=50), nullable=False),
        sa.Column('restaurant_id', sa.Integer(), nullable=False),
        sa.Column('branch_id', sa.Integer(), nullable=False),
        sa.Column('menu_id', sa.Integer(), nullable=True),
        sa.Column('cashier_id', sa.Integer(), nullable=True),
        sa.Column('customer_id', sa.Integer(), nullable=True),
        sa.Column('table_label', sa.String(length=100), nullable=True),
        sa.Column('status', sa.String(length=20), nullable=False, server_default='HELD'),
        sa.Column('subtotal', sa.Numeric(12, 2), nullable=False, server_default='0.00'),
        sa.Column('discount_type', sa.String(length=20), nullable=True),
        sa.Column('discount_value', sa.Numeric(12, 2), nullable=False, server_default='0.00'),
        sa.Column('discount_amount', sa.Numeric(12, 2), nullable=False, server_default='0.00'),
        sa.Column('discount_reason', sa.String(length=250), nullable=True),
        sa.Column('discount_approved_by_id', sa.Integer(), nullable=True),
        sa.Column('total_amount', sa.Numeric(12, 2), nullable=False, server_default='0.00'),
        sa.Column('payment_method', sa.String(length=30), nullable=True),
        sa.Column('idempotency_key', sa.String(length=100), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('paid_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('is_deleted', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.ForeignKeyConstraint(['restaurant_id'], ['restaurants.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['branch_id'], ['branches.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['menu_id'], ['menus.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['cashier_id'], ['users.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['customer_id'], ['customers.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['discount_approved_by_id'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('idempotency_key'),
    )
    op.create_index('ix_pos_orders_order_number', 'pos_orders', ['order_number'])
    op.create_index('ix_pos_orders_restaurant_id', 'pos_orders', ['restaurant_id'])
    op.create_index('ix_pos_orders_branch_id', 'pos_orders', ['branch_id'])
    op.create_index('ix_pos_orders_customer_id', 'pos_orders', ['customer_id'])
    op.create_index('ix_pos_orders_status', 'pos_orders', ['status'])
    op.create_index('ix_pos_orders_paid_at', 'pos_orders', ['paid_at'])

    # pos_order_items
    op.create_table(
        'pos_order_items',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('order_id', sa.Integer(), nullable=False),
        sa.Column('product_id', sa.Integer(), nullable=False),
        sa.Column('product_name_snapshot', sa.String(length=200), nullable=False),
        sa.Column('product_type_snapshot', sa.String(length=20), nullable=False, server_default='FOOD'),
        sa.Column('print_station_snapshot', sa.String(length=40), nullable=False, server_default='KOT'),
        sa.Column('unit_price', sa.Numeric(12, 2), nullable=False),
        sa.Column('quantity', sa.Integer(), nullable=False, server_default='1'),
        sa.Column('printed_quantity', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('notes', sa.String(length=250), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('is_deleted', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.ForeignKeyConstraint(['order_id'], ['pos_orders.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['product_id'], ['products.id'], ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_pos_order_items_order_id', 'pos_order_items', ['order_id'])
    op.create_index('ix_pos_order_items_product_id', 'pos_order_items', ['product_id'])

    # discount_approval_requests
    op.create_table(
        'discount_approval_requests',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('restaurant_id', sa.Integer(), nullable=False),
        sa.Column('branch_id', sa.Integer(), nullable=False),
        sa.Column('requested_by_id', sa.Integer(), nullable=False),
        sa.Column('approver_user_id', sa.Integer(), nullable=False),
        sa.Column('otp_hash', sa.String(length=255), nullable=False),
        sa.Column('discount_type', sa.String(length=20), nullable=False),
        sa.Column('discount_value', sa.Numeric(12, 2), nullable=False),
        sa.Column('reason', sa.String(length=250), nullable=True),
        sa.Column('status', sa.String(length=20), nullable=False, server_default='PENDING'),
        sa.Column('attempts', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('approved_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('is_deleted', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.ForeignKeyConstraint(['restaurant_id'], ['restaurants.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['branch_id'], ['branches.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['requested_by_id'], ['users.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['approver_user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_discount_approval_requests_restaurant_id', 'discount_approval_requests', ['restaurant_id'])
    op.create_index('ix_discount_approval_requests_branch_id', 'discount_approval_requests', ['branch_id'])
    op.create_index('ix_discount_approval_requests_status', 'discount_approval_requests', ['status'])


def downgrade() -> None:
    op.drop_table('discount_approval_requests')
    op.drop_table('pos_order_items')
    op.drop_table('pos_orders')
    op.drop_table('print_stations')
    op.drop_table('customers')
    op.drop_column('products', 'print_station')
    op.drop_column('categories', 'print_station')
    op.drop_index('ix_users_phone', table_name='users')
    op.drop_column('users', 'phone')
