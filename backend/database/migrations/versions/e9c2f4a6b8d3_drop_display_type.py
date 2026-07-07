"""drop display_type from fund_transactions (표시형식 제거)

Revision ID: e9c2f4a6b8d3
Revises: d8b1f3c5a7e2
Create Date: 2026-06-30 21:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'e9c2f4a6b8d3'
down_revision: Union[str, None] = 'd8b1f3c5a7e2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_column('fund_transactions', 'display_type')


def downgrade() -> None:
    op.add_column('fund_transactions', sa.Column('display_type', sa.String(length=20), nullable=True))
