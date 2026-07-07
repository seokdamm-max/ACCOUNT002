"""add fx_rates (USD/KRW 환율 캐시)

Revision ID: f2c4a6b8d0e3
Revises: e1b5d7f9c2a4
Create Date: 2026-06-30 13:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'f2c4a6b8d0e3'
down_revision: Union[str, None] = 'e1b5d7f9c2a4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'fx_rates',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('rate_date', sa.Date(), nullable=False),
        sa.Column('usd_krw', sa.Numeric(12, 4), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_fx_rates_rate_date'), 'fx_rates', ['rate_date'], unique=True)


def downgrade() -> None:
    op.drop_index(op.f('ix_fx_rates_rate_date'), table_name='fx_rates')
    op.drop_table('fx_rates')
