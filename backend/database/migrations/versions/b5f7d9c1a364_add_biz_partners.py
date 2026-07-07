"""add biz_partners table (거래처)

Revision ID: b5f7d9c1a364
Revises: a4e6c8b0f253
Create Date: 2026-06-28 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'b5f7d9c1a364'
down_revision: Union[str, None] = 'a4e6c8b0f253'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'biz_partners',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=True),
        sa.Column('biz_no', sa.String(length=10), nullable=True),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('ceo_name', sa.String(length=50), nullable=True),
        sa.Column('biz_item', sa.String(length=100), nullable=True),
        sa.Column('email', sa.String(length=100), nullable=True),
        sa.Column('phone', sa.String(length=30), nullable=True),
        sa.Column('memo', sa.String(length=200), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=True),
        sa.Column('created_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_biz_partners_company_id'), 'biz_partners', ['company_id'], unique=False)
    op.create_index(op.f('ix_biz_partners_biz_no'), 'biz_partners', ['biz_no'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_biz_partners_biz_no'), table_name='biz_partners')
    op.drop_index(op.f('ix_biz_partners_company_id'), table_name='biz_partners')
    op.drop_table('biz_partners')
