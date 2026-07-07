"""add display_type to fund_transactions (표시형식)

Revision ID: c6e0a8b2d4f1
Revises: b4f8d2a6c1e9
Create Date: 2026-06-30 19:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'c6e0a8b2d4f1'
down_revision: Union[str, None] = 'b4f8d2a6c1e9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('fund_transactions', sa.Column('display_type', sa.String(length=20), nullable=True))
    # 기존 데이터: 입금=보내는분, 출금=받는분
    op.execute("UPDATE fund_transactions SET display_type = CASE WHEN direction='IN' THEN '보내는분' ELSE '받는분' END WHERE display_type IS NULL")


def downgrade() -> None:
    op.drop_column('fund_transactions', 'display_type')
