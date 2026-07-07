"""add period_closes table (monthly close / posting lock)

Revision ID: c9a2f4b6d810
Revises: b7e3f0a91c52
Create Date: 2026-06-26 13:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'c9a2f4b6d810'
down_revision: Union[str, None] = 'b7e3f0a91c52'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'period_closes',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=False),
        sa.Column('year', sa.SmallInteger(), nullable=False),
        sa.Column('month', sa.SmallInteger(), nullable=False),
        sa.Column('is_closed', sa.Boolean(), nullable=False),
        sa.Column('closed_by', sa.Integer(), nullable=True),
        sa.Column('memo', sa.String(length=200), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('company_id', 'year', 'month', name='uq_period_close'),
    )
    op.create_index(op.f('ix_period_closes_company_id'), 'period_closes', ['company_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_period_closes_company_id'), table_name='period_closes')
    op.drop_table('period_closes')
