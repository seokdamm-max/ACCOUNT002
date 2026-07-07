"""add group_name (대분류) to fund_categories

Revision ID: e4c1a2f8b9d0
Revises: d7b9f1a3c586
Create Date: 2026-06-29 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'e4c1a2f8b9d0'
down_revision: Union[str, None] = 'd7b9f1a3c586'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('fund_categories', sa.Column('group_name', sa.String(length=50), nullable=True))


def downgrade() -> None:
    op.drop_column('fund_categories', 'group_name')
