"""add accrual_date(귀속일) to fund_transactions

Revision ID: d0a4c6e8f1b3
Revises: c9d3f5b7e8a2
Create Date: 2026-06-30 09:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'd0a4c6e8f1b3'
down_revision: Union[str, None] = 'c9d3f5b7e8a2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('fund_transactions', sa.Column('accrual_date', sa.Date(), nullable=True))
    # 기존 행은 귀속일 = 입출금일 로 초기화
    op.execute("UPDATE fund_transactions SET accrual_date = txn_date WHERE accrual_date IS NULL")
    op.create_index(op.f('ix_fund_transactions_accrual_date'), 'fund_transactions', ['accrual_date'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_fund_transactions_accrual_date'), table_name='fund_transactions')
    op.drop_column('fund_transactions', 'accrual_date')
