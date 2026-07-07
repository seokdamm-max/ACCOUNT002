"""add budget content column + category_order

Revision ID: b4f8d2a6c1e9
Revises: a3e7c9d1f5b2
Create Date: 2026-06-30 17:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'b4f8d2a6c1e9'
down_revision: Union[str, None] = 'a3e7c9d1f5b2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('budget_lines', sa.Column('content', sa.String(length=300), nullable=True))
    op.add_column('budget_plans', sa.Column('category_order', sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column('budget_plans', 'category_order')
    op.drop_column('budget_lines', 'content')
