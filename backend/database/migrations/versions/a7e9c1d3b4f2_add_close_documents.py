"""add close_checklist_items + close_attachments (월간 마감 자료)

Revision ID: a7e9c1d3b4f2
Revises: f5d2b3c9a1e7
Create Date: 2026-06-29 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'a7e9c1d3b4f2'
down_revision: Union[str, None] = 'f5d2b3c9a1e7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'close_checklist_items',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=False),
        sa.Column('year', sa.SmallInteger(), nullable=False),
        sa.Column('month', sa.SmallInteger(), nullable=False),
        sa.Column('doc_type', sa.String(length=30), nullable=False),
        sa.Column('title', sa.String(length=100), nullable=False),
        sa.Column('status', sa.String(length=12), nullable=False),
        sa.Column('memo', sa.String(length=300), nullable=True),
        sa.Column('is_default', sa.Boolean(), nullable=False),
        sa.Column('sort_order', sa.Integer(), nullable=True),
        sa.Column('created_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_close_checklist_items_company_id'), 'close_checklist_items', ['company_id'], unique=False)

    op.create_table(
        'close_attachments',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('checklist_id', sa.Integer(), nullable=False),
        sa.Column('company_id', sa.Integer(), nullable=False),
        sa.Column('orig_name', sa.String(length=255), nullable=False),
        sa.Column('stored_name', sa.String(length=255), nullable=False),
        sa.Column('mime', sa.String(length=100), nullable=True),
        sa.Column('size', sa.Integer(), nullable=True),
        sa.Column('uploaded_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['checklist_id'], ['close_checklist_items.id'], ),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_close_attachments_checklist_id'), 'close_attachments', ['checklist_id'], unique=False)
    op.create_index(op.f('ix_close_attachments_company_id'), 'close_attachments', ['company_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_close_attachments_company_id'), table_name='close_attachments')
    op.drop_index(op.f('ix_close_attachments_checklist_id'), table_name='close_attachments')
    op.drop_table('close_attachments')
    op.drop_index(op.f('ix_close_checklist_items_company_id'), table_name='close_checklist_items')
    op.drop_table('close_checklist_items')
