"""backfill display_type from counterparty (거래처 값으로)

Revision ID: d8b1f3c5a7e2
Revises: c6e0a8b2d4f1
Create Date: 2026-06-30 20:00:00.000000

"""
from typing import Sequence, Union

from alembic import op

revision: str = 'd8b1f3c5a7e2'
down_revision: Union[str, None] = 'c6e0a8b2d4f1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 표시형식은 라벨('보내는분/받는분')이 아니라 거래처 값으로
    op.execute(
        "UPDATE fund_transactions SET display_type = counterparty "
        "WHERE display_type IN ('보내는분', '받는분') OR display_type IS NULL"
    )


def downgrade() -> None:
    pass
