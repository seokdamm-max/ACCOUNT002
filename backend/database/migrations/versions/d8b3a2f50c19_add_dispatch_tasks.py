"""add dispatch_tasks table (Brain OS dispatch history)

Revision ID: d8b3a2f50c19
Revises: c7d5e1f93a64
Create Date: 2026-06-25 11:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = 'd8b3a2f50c19'
down_revision: Union[str, None] = 'c7d5e1f93a64'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'dispatch_tasks',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('agent_id', sa.Integer(), nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=True),
        sa.Column('session_id', sa.String(length=120), nullable=True),
        sa.Column('brainos_task_id', sa.String(length=120), nullable=True),
        sa.Column('message', sa.Text(), nullable=False),
        sa.Column('request', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('response', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('status', sa.String(length=30), nullable=False, server_default='DISPATCHED'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['agent_id'], ['agents.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_dispatch_tasks_agent_id'), 'dispatch_tasks', ['agent_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_dispatch_tasks_agent_id'), table_name='dispatch_tasks')
    op.drop_table('dispatch_tasks')
