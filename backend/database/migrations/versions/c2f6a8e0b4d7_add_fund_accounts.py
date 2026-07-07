"""add fund_accounts + fund_transactions.account_id

Revision ID: c2f6a8e0b4d7
Revises: f1a3c5e7b9d2
Create Date: 2026-07-01 11:45:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'c2f6a8e0b4d7'
down_revision: Union[str, None] = 'f1a3c5e7b9d2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'fund_accounts',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=50), nullable=False),
        sa.Column('bank_name', sa.String(length=50), nullable=True),
        sa.Column('account_no', sa.String(length=50), nullable=True),
        sa.Column('currency', sa.String(length=10), nullable=False, server_default='KRW'),
        sa.Column('bank_format_id', sa.Integer(), nullable=True),
        sa.Column('sort_order', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column('created_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.ForeignKeyConstraint(['bank_format_id'], ['bank_formats.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_fund_accounts_company_id'), 'fund_accounts', ['company_id'], unique=False)

    op.add_column('fund_transactions', sa.Column('account_id', sa.Integer(), nullable=True))
    op.create_index(op.f('ix_fund_transactions_account_id'), 'fund_transactions', ['account_id'], unique=False)
    op.create_foreign_key(
        'fk_fund_transactions_account_id', 'fund_transactions', 'fund_accounts',
        ['account_id'], ['id'],
    )


def downgrade() -> None:
    op.drop_constraint('fk_fund_transactions_account_id', 'fund_transactions', type_='foreignkey')
    op.drop_index(op.f('ix_fund_transactions_account_id'), table_name='fund_transactions')
    op.drop_column('fund_transactions', 'account_id')
    op.drop_index(op.f('ix_fund_accounts_company_id'), table_name='fund_accounts')
    op.drop_table('fund_accounts')
