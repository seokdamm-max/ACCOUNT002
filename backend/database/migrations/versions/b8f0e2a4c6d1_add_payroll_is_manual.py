"""add is_manual to payroll_records (명세서 수동수정 보존)

Revision ID: b8f0e2a4c6d1
Revises: a7e9c1d3b4f2
Create Date: 2026-06-29 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'b8f0e2a4c6d1'
down_revision: Union[str, None] = 'a7e9c1d3b4f2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'payroll_records',
        sa.Column('is_manual', sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    op.drop_column('payroll_records', 'is_manual')
