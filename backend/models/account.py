"""계정과목 모델 (chart_of_accounts)."""

from sqlalchemy import Boolean, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin


class ChartOfAccount(IntPkMixin, Base):
    """계정과목 체계. company_id NULL = 전체 공통."""

    __tablename__ = "chart_of_accounts"

    company_id: Mapped[int | None] = mapped_column(
        ForeignKey("companies.id"), index=True
    )
    account_code: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    account_name: Mapped[str] = mapped_column(String(100), nullable=False)
    account_type: Mapped[str] = mapped_column(String(20), nullable=False)
    # ASSET|LIABILITY|EQUITY|REVENUE|EXPENSE
    parent_code: Mapped[str | None] = mapped_column(String(10))
    is_system: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
