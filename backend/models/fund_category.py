"""자금일보 항목(분류) 모델 (fund_categories).

업체별 또는 공통(company_id NULL)으로 자금 거래의 '항목'을 관리한다.
"""

from sqlalchemy import Boolean, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class FundCategory(IntPkMixin, TimestampMixin, Base):
    """자금일보 항목(분류)."""

    __tablename__ = "fund_categories"

    company_id: Mapped[int | None] = mapped_column(
        ForeignKey("companies.id"), index=True
    )  # NULL = 공통
    group_name: Mapped[str | None] = mapped_column(String(50))  # 대분류
    name: Mapped[str] = mapped_column(String(50), nullable=False)  # 중분류(항목명)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[int | None] = mapped_column(Integer)
