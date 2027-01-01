"""add_menu_apply_service_charge

Revision ID: k2e3f4a5b6c7
Revises: j1d2e3f4a5b6
Create Date: 2026-12-22 21:35:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "k2e3f4a5b6c7"
down_revision: Union[str, None] = "j1d2e3f4a5b6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "menus",
        sa.Column(
            "apply_service_charge",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("true"),
        ),
    )


def downgrade() -> None:
    op.drop_column("menus", "apply_service_charge")
