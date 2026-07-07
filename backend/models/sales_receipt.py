"""카드매출·현금영수증 모델 (sales_receipts) — 수동 업로드(추후 API 연동)."""

from datetime import date

from sqlalchemy import Date, ForeignKey, Integer, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class SalesReceipt(IntPkMixin, TimestampMixin, Base):
    """카드매출/현금영수증 매출 1건."""

    __tablename__ = "sales_receipts"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    sale_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    sale_type: Mapped[str] = mapped_column(String(20), nullable=False)  # CARD | CASH_RECEIPT
    card_issuer: Mapped[str | None] = mapped_column(String(50))  # 카드사
    counterparty: Mapped[str | None] = mapped_column(String(100))  # 가맹점/거래처
    approval_no: Mapped[str | None] = mapped_column(String(40))  # 승인번호
    supply_amount: Mapped[float] = mapped_column(Numeric(15, 2), nullable=False)
    vat_amount: Mapped[float] = mapped_column(Numeric(15, 2), nullable=False)
    total_amount: Mapped[float] = mapped_column(Numeric(15, 2), nullable=False)
    memo: Mapped[str | None] = mapped_column(String(200))
    created_by: Mapped[int | None] = mapped_column(Integer)
