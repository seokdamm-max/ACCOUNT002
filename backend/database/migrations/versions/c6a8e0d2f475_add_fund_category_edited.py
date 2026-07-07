"""add fund_transactions.category_edited

Revision ID: c6a8e0d2f475
Revises: b5f7d9c1a364
Create Date: 2026-06-28 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'c6a8e0d2f475'
down_revision: Union[str, None] = 'b5f7d9c1a364'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'fund_transactions',
        sa.Column('category_edited', sa.Boolean(), nullable=False, server_default=sa.text('false')),
    )


def downgrade() -> None:
    op.drop_column('fund_transactions', 'category_edited')
