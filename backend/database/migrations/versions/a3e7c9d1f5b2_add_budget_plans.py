"""add budget_plans + budget_lines (자금 운용안)

Revision ID: a3e7c9d1f5b2
Revises: f2c4a6b8d0e3
Create Date: 2026-06-30 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'a3e7c9d1f5b2'
down_revision: Union[str, None] = 'f2c4a6b8d0e3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'budget_plans',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('currency', sa.String(length=10), nullable=False),
        sa.Column('fx_rate', sa.Numeric(12, 4), nullable=True),
        sa.Column('carryover', sa.Numeric(20, 2), nullable=True),
        sa.Column('periods', sa.JSON(), nullable=True),
        sa.Column('sort_order', sa.Integer(), nullable=True),
        sa.Column('created_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_budget_plans_company_id'), 'budget_plans', ['company_id'], unique=False)

    op.create_table(
        'budget_lines',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('plan_id', sa.Integer(), nullable=False),
        sa.Column('kind', sa.String(length=10), nullable=False),
        sa.Column('category', sa.String(length=50), nullable=True),
        sa.Column('item', sa.String(length=200), nullable=True),
        sa.Column('memo', sa.String(length=300), nullable=True),
        sa.Column('amounts', sa.JSON(), nullable=True),
        sa.Column('sort_order', sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(['plan_id'], ['budget_plans.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_budget_lines_plan_id'), 'budget_lines', ['plan_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_budget_lines_plan_id'), table_name='budget_lines')
    op.drop_table('budget_lines')
    op.drop_index(op.f('ix_budget_plans_company_id'), table_name='budget_plans')
    op.drop_table('budget_plans')
