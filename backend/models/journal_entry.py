"""전표 모델 (journal_entries, journal_entry_lines) — 복식부기."""

from datetime import date

from sqlalchemy import (
    Date,
    ForeignKey,
    Integer,
    Numeric,
    SmallInteger,
    String,
)
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class JournalEntry(IntPkMixin, TimestampMixin, Base):
    """전표 헤더."""

    __tablename__ = "journal_entries"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    entry_no: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    entry_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    description: Mapped[str | None] = mapped_column(String(500))
    entry_type: Mapped[str | None] = mapped_column(String(30))  # PAYROLL|SALES|PURCHASE|TAX|BANK
    source_type: Mapped[str | None] = mapped_column(String(30))  # 전표 생성 원천
    source_id: Mapped[int | None] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), default="DRAFT")
    created_by: Mapped[int | None] = mapped_column(Integer)
    approved_by: Mapped[int | None] = mapped_column(Integer)


class JournalEntryLine(IntPkMixin, Base):
    """전표 분개 라인(차변/대변)."""

    __tablename__ = "journal_entry_lines"

    entry_id: Mapped[int] = mapped_column(
        ForeignKey("journal_entries.id"), nullable=False, index=True
    )
    line_no: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    account_code: Mapped[str] = mapped_column(String(10), nullable=False)
    account_name: Mapped[str] = mapped_column(String(100), nullable=False)
    debit: Mapped[float] = mapped_column(Numeric(15, 2), default=0)
    credit: Mapped[float] = mapped_column(Numeric(15, 2), default=0)
    description: Mapped[str | None] = mapped_column(String(200))
