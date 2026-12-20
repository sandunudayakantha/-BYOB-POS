"""add finance payment status and inventory purchase link

Revision ID: b3c4d5e6f7a8
Revises: a2b3c4d5e6f7
Create Date: 2026-11-30 08:51:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b3c4d5e6f7a8"
down_revision: Union[str, None] = "a2b3c4d5e6f7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "finance_entries",
        sa.Column("payment_status", sa.String(length=20), server_default="PAID", nullable=False),
    )
    op.add_column("finance_entries", sa.Column("due_date", sa.Date(), nullable=True))
    op.add_column(
        "finance_entries",
        sa.Column("cheque_no", sa.String(length=100), server_default="", nullable=False),
    )
    op.add_column(
        "finance_entries",
        sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "finance_entries",
        sa.Column("settled_method", sa.String(length=30), nullable=True),
    )
    op.add_column(
        "finance_entries",
        sa.Column("source_type", sa.String(length=40), server_default="MANUAL", nullable=False),
    )
    op.add_column("finance_entries", sa.Column("source_id", sa.Integer(), nullable=True))

    op.create_index("ix_finance_entries_payment_status", "finance_entries", ["payment_status"])
    op.create_index("ix_finance_entries_due_date", "finance_entries", ["due_date"])
    op.create_index("ix_finance_entries_source_type", "finance_entries", ["source_type"])


def downgrade() -> None:
    op.drop_index("ix_finance_entries_source_type", table_name="finance_entries")
    op.drop_index("ix_finance_entries_due_date", table_name="finance_entries")
    op.drop_index("ix_finance_entries_payment_status", table_name="finance_entries")
    op.drop_column("finance_entries", "source_id")
    op.drop_column("finance_entries", "source_type")
    op.drop_column("finance_entries", "settled_method")
    op.drop_column("finance_entries", "paid_at")
    op.drop_column("finance_entries", "cheque_no")
    op.drop_column("finance_entries", "due_date")
    op.drop_column("finance_entries", "payment_status")
