"""add_product_type_and_category_type

Revision ID: c4d8e2f1a9b0
Revises: 9c678129de42
Create Date: 2026-11-27 16:35:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c4d8e2f1a9b0'
down_revision: Union[str, Sequence[str], None] = ('2b0eb450a0f6', '9c678129de42')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'products',
        sa.Column('product_type', sa.String(length=20), server_default='FOOD', nullable=False),
    )
    op.create_index('ix_products_product_type', 'products', ['product_type'], unique=False)
    op.add_column(
        'categories',
        sa.Column('category_type', sa.String(length=20), server_default='BOTH', nullable=False),
    )
    op.create_index('ix_categories_category_type', 'categories', ['category_type'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_categories_category_type', table_name='categories')
    op.drop_column('categories', 'category_type')
    op.drop_index('ix_products_product_type', table_name='products')
    op.drop_column('products', 'product_type')
