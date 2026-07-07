"""add fund_categories table + fund_transactions.category

Revision ID: a4e6c8b0f253
Revises: f3d5a7c9e142
Create Date: 2026-06-27 11:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'a4e6c8b0f253'
down_revision: Union[str, None] = 'f3d5a7c9e142'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('fund_transactions', sa.Column('category', sa.String(length=50), nullable=True))
    op.create_table(
        'fund_categories',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=True),
        sa.Column('name', sa.String(length=50), nullable=False),
        sa.Column('sort_order', sa.Integer(), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=True),
        sa.Column('created_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_fund_categories_company_id'), 'fund_categories', ['company_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_fund_categories_company_id'), table_name='fund_categories')
    op.drop_table('fund_categories')
    op.drop_column('fund_transactions', 'category')
