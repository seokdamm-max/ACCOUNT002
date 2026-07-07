"""migrate company biz_type to org-form axis (split from vat type)

Old model conflated org-form and vat-type into biz_type (CORP|SIMPLIFIED).
New model: biz_type = org form (CORP_STOCK..INDIVIDUAL), vat_type = GENERAL|SIMPLIFIED|EXEMPT.

Data migration:
  - biz_type 'CORP'        -> 'CORP_STOCK'  (seed corps are stock companies)
  - biz_type 'SIMPLIFIED'  -> 'INDIVIDUAL'  (was an individual simplified-tax business;
                                             vat_type already holds 'SIMPLIFIED')

Revision ID: c7d5e1f93a64
Revises: b2e4d9f1a823
Create Date: 2026-06-25 09:00:00.000000

"""
from typing import Sequence, Union

from alembic import op

revision: str = 'c7d5e1f93a64'
down_revision: Union[str, None] = 'b2e4d9f1a823'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("UPDATE companies SET biz_type = 'CORP_STOCK' WHERE biz_type = 'CORP'")
    op.execute("UPDATE companies SET biz_type = 'INDIVIDUAL' WHERE biz_type = 'SIMPLIFIED'")


def downgrade() -> None:
    # INDIVIDUAL -> SIMPLIFIED only when vat_type is simplified (best-effort reversal).
    op.execute(
        "UPDATE companies SET biz_type = 'SIMPLIFIED' "
        "WHERE biz_type = 'INDIVIDUAL' AND vat_type = 'SIMPLIFIED'"
    )
    op.execute("UPDATE companies SET biz_type = 'CORP' WHERE biz_type LIKE 'CORP\\_%' ESCAPE '\\'")
