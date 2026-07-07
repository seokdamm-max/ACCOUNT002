"""add fixed_assets table (depreciation)

Revision ID: d1b3e5a7c920
Revises: c9a2f4b6d810
Create Date: 2026-06-26 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'd1b3e5a7c920'
down_revision: Union[str, None] = 'c9a2f4b6d810'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'fixed_assets',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('asset_account_code', sa.String(length=10), nullable=False),
        sa.Column('acquisition_date', sa.Date(), nullable=False),
        sa.Column('acquisition_cost', sa.Numeric(precision=15, scale=2), nullable=False),
        sa.Column('salvage_value', sa.Numeric(precision=15, scale=2), nullable=True),
        sa.Column('useful_life_years', sa.SmallInteger(), nullable=False),
        sa.Column('method', sa.String(length=20), nullable=True),
        sa.Column('memo', sa.String(length=200), nullable=True),
        sa.Column('disposed_date', sa.Date(), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=True),
        sa.Column('created_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_fixed_assets_company_id'), 'fixed_assets', ['company_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_fixed_assets_company_id'), table_name='fixed_assets')
    op.drop_table('fixed_assets')
