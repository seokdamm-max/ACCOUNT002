"""add payroll_insurance_notices

Revision ID: d3a7f1c9e264
Revises: c2f6a8e0b4d7
Create Date: 2026-07-03 09:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = 'd3a7f1c9e264'
down_revision: Union[str, None] = 'c2f6a8e0b4d7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'payroll_insurance_notices',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=False),
        sa.Column('pay_year', sa.SmallInteger(), nullable=False),
        sa.Column('pay_month', sa.SmallInteger(), nullable=False),
        sa.Column('insurance_type', sa.String(length=4), nullable=False),
        sa.Column('orig_name', sa.String(length=255), nullable=False),
        sa.Column('stored_name', sa.String(length=255), nullable=False),
        sa.Column('mime', sa.String(length=100), nullable=True),
        sa.Column('size', sa.Integer(), nullable=True),
        sa.Column('parsed', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('matched_count', sa.Integer(), nullable=True),
        sa.Column('total_count', sa.Integer(), nullable=True),
        sa.Column('applied', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column('uploaded_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_payroll_insurance_notices_company_id'), 'payroll_insurance_notices', ['company_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_payroll_insurance_notices_company_id'), table_name='payroll_insurance_notices')
    op.drop_table('payroll_insurance_notices')
