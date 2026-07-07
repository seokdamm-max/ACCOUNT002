"""쇼핑몰 플랫폼 정산 모델 (ecommerce_settlements)."""

from datetime import date

from sqlalchemy import Date, ForeignKey, Integer, Numeric, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin


class EcommerceSettlement(IntPkMixin, Base):
    """네이버/쿠팡/자사몰 정산 내역."""

    __tablename__ = "ecommerce_settlements"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    platform: Mapped[str] = mapped_column(String(30), nullable=False)  # NAVER|COUPANG|SELFMALL
    settlement_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    period_start: Mapped[date | None] = mapped_column(Date)
    period_end: Mapped[date | None] = mapped_column(Date)
    gross_sales: Mapped[float] = mapped_column(Numeric(15, 2), default=0)
    platform_fee: Mapped[float] = mapped_column(Numeric(10, 2), default=0)
    shipping_fee: Mapped[float] = mapped_column(Numeric(10, 2), default=0)
    refund_amount: Mapped[float] = mapped_column(Numeric(10, 2), default=0)
    vat_amount: Mapped[float] = mapped_column(Numeric(10, 2), default=0)
    net_amount: Mapped[float] = mapped_column(Numeric(15, 2), nullable=False)
    raw_data: Mapped[dict | None] = mapped_column(JSONB)
    journal_entry_id: Mapped[int | None] = mapped_column(Integer)
