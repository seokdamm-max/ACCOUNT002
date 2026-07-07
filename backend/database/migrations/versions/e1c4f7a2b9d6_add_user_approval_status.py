"""add approval_status to users (self-signup approval flow)

Existing rows default to APPROVED (admin/seed accounts stay usable).
New self-signups are created as PENDING by the API.

Revision ID: e1c4f7a2b9d6
Revises: d8b3a2f50c19
Create Date: 2026-06-25 13:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'e1c4f7a2b9d6'
down_revision: Union[str, None] = 'd8b3a2f50c19'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'users',
        sa.Column('approval_status', sa.String(length=20), nullable=False, server_default='APPROVED'),
    )


def downgrade() -> None:
    op.drop_column('users', 'approval_status')
