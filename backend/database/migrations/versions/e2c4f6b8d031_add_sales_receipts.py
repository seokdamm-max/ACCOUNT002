"""add sales_receipts table (card sales / cash receipts manual upload)

Revision ID: e2c4f6b8d031
Revises: d1b3e5a7c920
Create Date: 2026-06-26 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'e2c4f6b8d031'
down_revision: Union[str, None] = 'd1b3e5a7c920'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'sales_receipts',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=False),
        sa.Column('sale_date', sa.Date(), nullable=False),
        sa.Column('sale_type', sa.String(length=20), nullable=False),
        sa.Column('card_issuer', sa.String(length=50), nullable=True),
        sa.Column('counterparty', sa.String(length=100), nullable=True),
        sa.Column('approval_no', sa.String(length=40), nullable=True),
        sa.Column('supply_amount', sa.Numeric(precision=15, scale=2), nullable=False),
        sa.Column('vat_amount', sa.Numeric(precision=15, scale=2), nullable=False),
        sa.Column('total_amount', sa.Numeric(precision=15, scale=2), nullable=False),
        sa.Column('memo', sa.String(length=200), nullable=True),
        sa.Column('created_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_sales_receipts_company_id'), 'sales_receipts', ['company_id'], unique=False)
    op.create_index(op.f('ix_sales_receipts_sale_date'), 'sales_receipts', ['sale_date'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_sales_receipts_sale_date'), table_name='sales_receipts')
    op.drop_index(op.f('ix_sales_receipts_company_id'), table_name='sales_receipts')
    op.drop_table('sales_receipts')
