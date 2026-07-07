"""add must_change_password to users; force seed admin to change default password

Revision ID: f3a9c1d6e482
Revises: e1c4f7a2b9d6
Create Date: 2026-06-25 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'f3a9c1d6e482'
down_revision: Union[str, None] = 'e1c4f7a2b9d6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'users',
        sa.Column('must_change_password', sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    # 기본 비밀번호로 시드된 관리자 계정은 최초 로그인 시 비밀번호 변경을 강제한다.
    op.execute(
        "UPDATE users SET must_change_password = true WHERE email = 'admin@accagent.com'"
    )


def downgrade() -> None:
    op.drop_column('users', 'must_change_password')
