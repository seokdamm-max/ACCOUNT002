"""add fund_currencies table + seed KRW/USD/USDT

Revision ID: d7b9f1a3c586
Revises: c6a8e0d2f475
Create Date: 2026-06-29 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'd7b9f1a3c586'
down_revision: Union[str, None] = 'c6a8e0d2f475'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    t = op.create_table(
        'fund_currencies',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=True),
        sa.Column('code', sa.String(length=10), nullable=False),
        sa.Column('label', sa.String(length=30), nullable=False),
        sa.Column('symbol', sa.String(length=8), nullable=True),
        sa.Column('decimals', sa.Integer(), nullable=True),
        sa.Column('sort_order', sa.Integer(), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=True),
        sa.Column('created_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_fund_currencies_company_id'), 'fund_currencies', ['company_id'], unique=False)
    op.bulk_insert(t, [
        {"company_id": None, "code": "KRW", "label": "한화", "symbol": "₩", "decimals": 0, "sort_order": 0, "is_active": True},
        {"company_id": None, "code": "USD", "label": "달러", "symbol": "$", "decimals": 2, "sort_order": 1, "is_active": True},
        {"company_id": None, "code": "USDT", "label": "USDT 코인", "symbol": "₮", "decimals": 8, "sort_order": 2, "is_active": True},
    ])


def downgrade() -> None:
    op.drop_index(op.f('ix_fund_currencies_company_id'), table_name='fund_currencies')
    op.drop_table('fund_currencies')
