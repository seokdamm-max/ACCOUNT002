"""add oauth columns to users

Revision ID: a3f1c8e2b047
Revises: 18a84d72cd53
Create Date: 2026-06-24 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a3f1c8e2b047'
down_revision: Union[str, None] = '18a84d72cd53'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column('users', 'hashed_password', nullable=True)
    op.add_column('users', sa.Column('oauth_provider', sa.String(50), nullable=True))
    op.add_column('users', sa.Column('oauth_sub', sa.String(255), nullable=True))
    op.create_index('ix_users_oauth_sub', 'users', ['oauth_sub'], unique=True)


def downgrade() -> None:
    op.drop_index('ix_users_oauth_sub', table_name='users')
    op.drop_column('users', 'oauth_sub')
    op.drop_column('users', 'oauth_provider')
    op.alter_column('users', 'hashed_password', nullable=False)
