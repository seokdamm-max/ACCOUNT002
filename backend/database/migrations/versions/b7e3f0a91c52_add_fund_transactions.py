"""add fund_transactions table (daily cash / fund report)

Revision ID: b7e3f0a91c52
Revises: a1b2c3d4e5f6
Create Date: 2026-06-26 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'b7e3f0a91c52'
down_revision: Union[str, None] = 'a1b2c3d4e5f6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'fund_transactions',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=False),
        sa.Column('txn_date', sa.Date(), nullable=False),
        sa.Column('currency', sa.String(length=10), nullable=False),
        sa.Column('direction', sa.String(length=3), nullable=False),
        sa.Column('amount', sa.Numeric(precision=20, scale=8), nullable=False),
        sa.Column('counterparty', sa.String(length=100), nullable=True),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('created_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.ForeignKeyConstraint(['created_by'], ['users.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_fund_transactions_company_id'), 'fund_transactions', ['company_id'], unique=False)
    op.create_index(op.f('ix_fund_transactions_txn_date'), 'fund_transactions', ['txn_date'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_fund_transactions_txn_date'), table_name='fund_transactions')
    op.drop_index(op.f('ix_fund_transactions_company_id'), table_name='fund_transactions')
    op.drop_table('fund_transactions')
