"""add amount_paid for partial settlements and bounced cheques

Revision ID: c4d5e6f7a8b9
Revises: b3c4d5e6f7a8
Create Date: 2026-12-03 13:12:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c4d5e6f7a8b9"
down_revision: Union[str, None] = "b3c4d5e6f7a8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "finance_entries",
        sa.Column("amount_paid", sa.Numeric(precision=12, scale=2), server_default="0.00", nullable=False),
    )
    # Backfill already-PAID entries so amount_paid matches amount
    op.execute("UPDATE finance_entries SET amount_paid = amount WHERE payment_status = 'PAID'")


def downgrade() -> None:
    op.drop_column("finance_entries", "amount_paid")
