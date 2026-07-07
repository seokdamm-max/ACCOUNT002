"""add company ownership (companies.created_by) and company_access table

Revision ID: a1b2c3d4e5f6
Revises: f3a9c1d6e482
Create Date: 2026-06-25 17:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, None] = 'f3a9c1d6e482'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('companies', sa.Column('created_by', sa.Integer(), nullable=True))
    op.create_index(op.f('ix_companies_created_by'), 'companies', ['created_by'], unique=False)
    op.create_foreign_key(
        'fk_companies_created_by_users', 'companies', 'users', ['created_by'], ['id']
    )

    op.create_table(
        'company_access',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('user_id', 'company_id', name='uq_company_access_user_company'),
    )
    op.create_index(op.f('ix_company_access_user_id'), 'company_access', ['user_id'], unique=False)
    op.create_index(op.f('ix_company_access_company_id'), 'company_access', ['company_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_company_access_company_id'), table_name='company_access')
    op.drop_index(op.f('ix_company_access_user_id'), table_name='company_access')
    op.drop_table('company_access')
    op.drop_constraint('fk_companies_created_by_users', 'companies', type_='foreignkey')
    op.drop_index(op.f('ix_companies_created_by'), table_name='companies')
    op.drop_column('companies', 'created_by')
