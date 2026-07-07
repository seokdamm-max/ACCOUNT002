"""세무신고 일정 모델 (tax_schedules)."""

from datetime import date

from sqlalchemy import Date, ForeignKey, Integer, Numeric, SmallInteger, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin


class TaxSchedule(IntPkMixin, Base):
    """연간 세무신고 일정. company_id NULL = 전체 공통."""

    __tablename__ = "tax_schedules"

    company_id: Mapped[int | None] = mapped_column(
        ForeignKey("companies.id"), index=True
    )
    schedule_type: Mapped[str] = mapped_column(String(50), nullable=False)
    # VAT_PRELIM_1|VAT_FINAL_1|VAT_PRELIM_2|VAT_FINAL_2|WITHHOLDING|INSURANCE|CORP_TAX|INCOME_STATEMENT
    tax_year: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    period_start: Mapped[date | None] = mapped_column(Date)
    period_end: Mapped[date | None] = mapped_column(Date)
    due_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    estimated_amount: Mapped[float | None] = mapped_column(Numeric(15, 2))
    actual_amount: Mapped[float | None] = mapped_column(Numeric(15, 2))
    status: Mapped[str] = mapped_column(String(20), default="PENDING")  # PENDING|FILED|PAID|OVERDUE
    filed_date: Mapped[date | None] = mapped_column(Date)
    agent_id: Mapped[int | None] = mapped_column(Integer)
    notes: Mapped[str | None] = mapped_column(Text)
