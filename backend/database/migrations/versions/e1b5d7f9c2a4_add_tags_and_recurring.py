"""add fund tags + recurring_rules (자금 흐름 분석)

Revision ID: e1b5d7f9c2a4
Revises: d0a4c6e8f1b3
Create Date: 2026-06-30 11:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'e1b5d7f9c2a4'
down_revision: Union[str, None] = 'd0a4c6e8f1b3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('fund_transactions', sa.Column('tags', sa.JSON(), nullable=True))
    op.execute("UPDATE fund_transactions SET tags = '[]'::json WHERE tags IS NULL")

    op.create_table(
        'recurring_rules',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('direction', sa.String(length=3), nullable=False),
        sa.Column('currency', sa.String(length=10), nullable=False),
        sa.Column('amount', sa.Numeric(20, 8), nullable=False),
        sa.Column('category', sa.String(length=50), nullable=True),
        sa.Column('counterparty', sa.String(length=100), nullable=True),
        sa.Column('period', sa.String(length=10), nullable=False),
        sa.Column('anchor_day', sa.SmallInteger(), nullable=True),
        sa.Column('weekday', sa.SmallInteger(), nullable=True),
        sa.Column('start_date', sa.Date(), nullable=False),
        sa.Column('end_date', sa.Date(), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('source_txn_id', sa.Integer(), nullable=True),
        sa.Column('created_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_recurring_rules_company_id'), 'recurring_rules', ['company_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_recurring_rules_company_id'), table_name='recurring_rules')
    op.drop_table('recurring_rules')
    op.drop_column('fund_transactions', 'tags')
