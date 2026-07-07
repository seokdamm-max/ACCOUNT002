"""add provider and auth_type to agents

Revision ID: b2e4d9f1a823
Revises: a3f1c8e2b047
Create Date: 2026-06-24 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b2e4d9f1a823'
down_revision: Union[str, None] = 'a3f1c8e2b047'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('agents', sa.Column('provider', sa.String(50), nullable=True))
    op.add_column('agents', sa.Column('auth_type', sa.String(20), nullable=False, server_default='API_KEY'))


def downgrade() -> None:
    op.drop_column('agents', 'auth_type')
    op.drop_column('agents', 'provider')
