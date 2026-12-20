"""add tenant scoped custom roles

Revision ID: g8b9c0d1e2f3
Revises: f7a8b9c0d1e2
Create Date: 2026-12-06 19:30:00.000000
"""

from alembic import op
import sqlalchemy as sa


revision = "g8b9c0d1e2f3"
down_revision = "f7a8b9c0d1e2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("roles", sa.Column("restaurant_id", sa.Integer(), nullable=True))
    op.create_index("ix_roles_restaurant_id", "roles", ["restaurant_id"])
    op.create_foreign_key(
        "fk_roles_restaurant_id", "roles", "restaurants", ["restaurant_id"], ["id"], ondelete="CASCADE"
    )
    # Drop legacy global unique constraint on roles.name if present
    conn = op.get_bind()
    if conn.dialect.name == "postgresql":
        op.execute("ALTER TABLE roles DROP CONSTRAINT IF EXISTS roles_name_key")
        op.execute("DROP INDEX IF EXISTS ix_roles_name")
    op.create_unique_constraint("uq_roles_restaurant_name", "roles", ["restaurant_id", "name"])


def downgrade() -> None:
    op.drop_constraint("uq_roles_restaurant_name", "roles", type_="unique")
    op.drop_constraint("fk_roles_restaurant_id", "roles", type_="foreignkey")
    op.drop_index("ix_roles_restaurant_id", table_name="roles")
    op.drop_column("roles", "restaurant_id")
