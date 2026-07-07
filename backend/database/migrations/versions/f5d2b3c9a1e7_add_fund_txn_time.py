"""add txn_time to fund_transactions (같은 날 순서 보존)

Revision ID: f5d2b3c9a1e7
Revises: e4c1a2f8b9d0
Create Date: 2026-06-29 13:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'f5d2b3c9a1e7'
down_revision: Union[str, None] = 'e4c1a2f8b9d0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('fund_transactions', sa.Column('txn_time', sa.Time(), nullable=True))


def downgrade() -> None:
    op.drop_column('fund_transactions', 'txn_time')
