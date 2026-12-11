"""add service charge to branches and pos orders

Revision ID: f7a8b9c0d1e2
Revises: e6f7a8b9c0d1
Create Date: 2026-12-04 18:05:00.000000
"""

from alembic import op
import sqlalchemy as sa


revision = "f7a8b9c0d1e2"
down_revision = "e6f7a8b9c0d1"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "branches",
        sa.Column("service_charge_percent", sa.Numeric(precision=5, scale=2), nullable=False, server_default="0.00"),
    )
    op.add_column(
        "pos_orders",
        sa.Column("service_charge_percent", sa.Numeric(precision=5, scale=2), nullable=False, server_default="0.00"),
    )
    op.add_column(
        "pos_orders",
        sa.Column("service_charge_amount", sa.Numeric(precision=12, scale=2), nullable=False, server_default="0.00"),
    )


def downgrade() -> None:
    op.drop_column("pos_orders", "service_charge_amount")
    op.drop_column("pos_orders", "service_charge_percent")
    op.drop_column("branches", "service_charge_percent")
