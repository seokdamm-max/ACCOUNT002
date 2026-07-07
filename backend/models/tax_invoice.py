"""세금계산서 모델 (tax_invoices)."""

from datetime import date

from sqlalchemy import Date, ForeignKey, Integer, Numeric, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin


class TaxInvoice(IntPkMixin, Base):
    """매출/매입 세금계산서."""

    __tablename__ = "tax_invoices"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    invoice_no: Mapped[str | None] = mapped_column(String(24))  # 국세청 승인번호(24자리)
    invoice_type: Mapped[str] = mapped_column(String(10), nullable=False)  # ISSUE|RECEIVE
    trade_type: Mapped[str] = mapped_column(String(10), default="TAXABLE")  # TAXABLE|ZERO|EXEMPT
    issue_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    supply_amount: Mapped[float] = mapped_column(Numeric(15, 2), nullable=False)
    tax_amount: Mapped[float] = mapped_column(Numeric(15, 2), nullable=False)
    total_amount: Mapped[float] = mapped_column(Numeric(15, 2), nullable=False)
    counterpart_biz_no: Mapped[str | None] = mapped_column(String(10))
    counterpart_name: Mapped[str | None] = mapped_column(String(100))
    items: Mapped[dict | None] = mapped_column(JSONB)
    journal_entry_id: Mapped[int | None] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), default="DRAFT")
