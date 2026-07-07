"""add token_wallets + token_transfers

Revision ID: e7f4b2a9c1d6
Revises: d3a7f1c9e264
Create Date: 2026-07-10 09:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'e7f4b2a9c1d6'
down_revision: Union[str, None] = 'd3a7f1c9e264'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'token_wallets',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('purpose', sa.String(length=100), nullable=True),
        sa.Column('address', sa.String(length=80), nullable=True),
        sa.Column('token_symbol', sa.String(length=20), nullable=False, server_default='TOKEN'),
        sa.Column('tier', sa.String(length=20), nullable=True),
        sa.Column('allocated_amount', sa.Numeric(30, 8), nullable=False, server_default='0'),
        sa.Column('burned_amount', sa.Numeric(30, 8), nullable=False, server_default='0'),
        sa.Column('opening_balance', sa.Numeric(30, 8), nullable=False, server_default='0'),
        sa.Column('lock_policy', sa.String(length=200), nullable=True),
        sa.Column('monthly_unlock_amount', sa.Numeric(30, 8), nullable=True),
        sa.Column('alloc_date', sa.Date(), nullable=True),
        sa.Column('memo', sa.Text(), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column('created_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_token_wallets_company_id'), 'token_wallets', ['company_id'], unique=False)
    op.create_index(op.f('ix_token_wallets_address'), 'token_wallets', ['address'], unique=False)

    op.create_table(
        'token_transfers',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=False),
        sa.Column('token_symbol', sa.String(length=20), nullable=False, server_default='TOKEN'),
        sa.Column('txn_date', sa.Date(), nullable=False),
        sa.Column('from_wallet_id', sa.Integer(), nullable=True),
        sa.Column('to_wallet_id', sa.Integer(), nullable=True),
        sa.Column('from_external', sa.String(length=120), nullable=True),
        sa.Column('to_external', sa.String(length=120), nullable=True),
        sa.Column('amount', sa.Numeric(30, 8), nullable=False),
        sa.Column('reason', sa.String(length=300), nullable=False),
        sa.Column('tx_hash', sa.String(length=100), nullable=True),
        sa.Column('memo', sa.Text(), nullable=True),
        sa.Column('created_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.ForeignKeyConstraint(['from_wallet_id'], ['token_wallets.id'], ),
        sa.ForeignKeyConstraint(['to_wallet_id'], ['token_wallets.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_token_transfers_company_id'), 'token_transfers', ['company_id'], unique=False)
    op.create_index(op.f('ix_token_transfers_txn_date'), 'token_transfers', ['txn_date'], unique=False)
    op.create_index(op.f('ix_token_transfers_from_wallet_id'), 'token_transfers', ['from_wallet_id'], unique=False)
    op.create_index(op.f('ix_token_transfers_to_wallet_id'), 'token_transfers', ['to_wallet_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_token_transfers_to_wallet_id'), table_name='token_transfers')
    op.drop_index(op.f('ix_token_transfers_from_wallet_id'), table_name='token_transfers')
    op.drop_index(op.f('ix_token_transfers_txn_date'), table_name='token_transfers')
    op.drop_index(op.f('ix_token_transfers_company_id'), table_name='token_transfers')
    op.drop_table('token_transfers')
    op.drop_index(op.f('ix_token_wallets_address'), table_name='token_wallets')
    op.drop_index(op.f('ix_token_wallets_company_id'), table_name='token_wallets')
    op.drop_table('token_wallets')
