"""add bank_formats table (per-bank import column mapping)

Revision ID: f3d5a7c9e142
Revises: e2c4f6b8d031
Create Date: 2026-06-27 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'f3d5a7c9e142'
down_revision: Union[str, None] = 'e2c4f6b8d031'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'bank_formats',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=True),
        sa.Column('bank_name', sa.String(length=50), nullable=False),
        sa.Column('default_currency', sa.String(length=10), nullable=True),
        sa.Column('header_keyword', sa.String(length=100), nullable=True),
        sa.Column('col_date', sa.String(length=50), nullable=True),
        sa.Column('col_in', sa.String(length=50), nullable=True),
        sa.Column('col_out', sa.String(length=50), nullable=True),
        sa.Column('col_amount', sa.String(length=50), nullable=True),
        sa.Column('col_direction', sa.String(length=50), nullable=True),
        sa.Column('col_counterparty', sa.String(length=50), nullable=True),
        sa.Column('col_memo', sa.String(length=50), nullable=True),
        sa.Column('col_currency', sa.String(length=50), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=True),
        sa.Column('created_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_bank_formats_company_id'), 'bank_formats', ['company_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_bank_formats_company_id'), table_name='bank_formats')
    op.drop_table('bank_formats')
