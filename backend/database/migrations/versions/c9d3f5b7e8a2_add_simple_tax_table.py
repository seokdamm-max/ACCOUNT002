"""add simple_tax_meta + simple_tax_brackets (근로소득 간이세액표)

Revision ID: c9d3f5b7e8a2
Revises: b8f0e2a4c6d1
Create Date: 2026-06-29 16:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'c9d3f5b7e8a2'
down_revision: Union[str, None] = 'b8f0e2a4c6d1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'simple_tax_meta',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('version', sa.String(length=50), nullable=False),
        sa.Column('row_count', sa.Integer(), nullable=True),
        sa.Column('base_10m', sa.JSON(), nullable=True),
        sa.Column('uploaded_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_table(
        'simple_tax_brackets',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('salary_min', sa.Integer(), nullable=False),
        sa.Column('salary_max', sa.Integer(), nullable=False),
        sa.Column('taxes', sa.JSON(), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_simple_tax_brackets_salary_min'), 'simple_tax_brackets', ['salary_min'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_simple_tax_brackets_salary_min'), table_name='simple_tax_brackets')
    op.drop_table('simple_tax_brackets')
    op.drop_table('simple_tax_meta')
