"""add card_usages + fund card-match columns

Revision ID: f1a3c5e7b9d2
Revises: e9c2f4a6b8d3
Create Date: 2026-07-01 09:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'f1a3c5e7b9d2'
down_revision: Union[str, None] = 'e9c2f4a6b8d3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'card_usages',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=False),
        sa.Column('card_type', sa.String(length=10), nullable=False),
        sa.Column('usage_date', sa.Date(), nullable=False),
        sa.Column('card_issuer', sa.String(length=50), nullable=True),
        sa.Column('card_last4', sa.String(length=4), nullable=True),
        sa.Column('merchant', sa.String(length=200), nullable=True),
        sa.Column('amount', sa.Numeric(15, 2), nullable=False),
        sa.Column('approval_no', sa.String(length=40), nullable=True),
        sa.Column('category', sa.String(length=50), nullable=True),
        sa.Column('memo', sa.String(length=300), nullable=True),
        sa.Column('match_status', sa.String(length=20), nullable=False),
        sa.Column('matched_fund_txn_id', sa.Integer(), nullable=True),
        sa.Column('created_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_card_usages_company_id'), 'card_usages', ['company_id'], unique=False)
    op.create_index(op.f('ix_card_usages_usage_date'), 'card_usages', ['usage_date'], unique=False)

    op.add_column('fund_transactions', sa.Column('is_card_candidate', sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column('fund_transactions', sa.Column('matched_card_id', sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column('fund_transactions', 'matched_card_id')
    op.drop_column('fund_transactions', 'is_card_candidate')
    op.drop_index(op.f('ix_card_usages_usage_date'), table_name='card_usages')
    op.drop_index(op.f('ix_card_usages_company_id'), table_name='card_usages')
    op.drop_table('card_usages')
