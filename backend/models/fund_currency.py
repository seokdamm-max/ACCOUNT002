"""자금일보 통화(화폐) 모델 (fund_currencies).

KRW/USD/USDT 등 통화 단위를 등록 관리. 외화·코인을 추후 추가 가능.
company_id NULL = 공통.
"""

from sqlalchemy import Boolean, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class FundCurrency(IntPkMixin, TimestampMixin, Base):
    """통화(화폐) 단위."""

    __tablename__ = "fund_currencies"

    company_id: Mapped[int | None] = mapped_column(
        ForeignKey("companies.id"), index=True
    )  # NULL = 공통
    code: Mapped[str] = mapped_column(String(10), nullable=False)  # KRW, USD, USDT, BTC ...
    label: Mapped[str] = mapped_column(String(30), nullable=False)  # 한화, 달러, USDT 코인
    symbol: Mapped[str | None] = mapped_column(String(8))  # ₩ $ ₮
    decimals: Mapped[int] = mapped_column(Integer, default=0)  # 표시 소수자리(원=0, 달러=2, 코인=8)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[int | None] = mapped_column(Integer)
