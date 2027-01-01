"""add_venue_space_hierarchy_and_images

Revision ID: j1d2e3f4a5b6
Revises: 59b56cd59c91
Create Date: 2026-12-22 20:20:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "j1d2e3f4a5b6"
down_revision: Union[str, None] = "59b56cd59c91"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("venue_spaces", sa.Column("parent_id", sa.Integer(), nullable=True))
    op.add_column(
        "venue_spaces",
        sa.Column("images", sa.JSON(), nullable=False, server_default="[]"),
    )
    op.create_index(
        op.f("ix_venue_spaces_parent_id"), "venue_spaces", ["parent_id"], unique=False
    )
    op.create_foreign_key(
        "fk_venue_spaces_parent_id",
        "venue_spaces",
        "venue_spaces",
        ["parent_id"],
        ["id"],
        ondelete="CASCADE",
    )


def downgrade() -> None:
    op.drop_constraint("fk_venue_spaces_parent_id", "venue_spaces", type_="foreignkey")
    op.drop_index(op.f("ix_venue_spaces_parent_id"), table_name="venue_spaces")
    op.drop_column("venue_spaces", "images")
    op.drop_column("venue_spaces", "parent_id")
