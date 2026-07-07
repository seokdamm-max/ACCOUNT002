"""통장·카드 거래 내역 모델 (bank_transactions)."""

from datetime import date

from sqlalchemy import Boolean, Date, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class BankTransaction(IntPkMixin, TimestampMixin, Base):
    """업로드된 통장/카드 거래 + AI 분류 결과."""

    __tablename__ = "bank_transactions"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    bank_code: Mapped[str] = mapped_column(String(20), nullable=False)  # KB|SHINHAN|IBK ...
    account_no: Mapped[str | None] = mapped_column(String(30))
    transaction_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    value_date: Mapped[date | None] = mapped_column(Date)
    description: Mapped[str | None] = mapped_column(String(500))
    debit: Mapped[float] = mapped_column(Numeric(15, 2), default=0)
    credit: Mapped[float] = mapped_column(Numeric(15, 2), default=0)
    balance: Mapped[float | None] = mapped_column(Numeric(15, 2))
    raw_data: Mapped[dict | None] = mapped_column(JSONB)  # 원본 데이터

    # AI 분류 결과
    ai_account_code: Mapped[str | None] = mapped_column(String(10))
    ai_account_name: Mapped[str | None] = mapped_column(String(100))
    ai_confidence: Mapped[float | None] = mapped_column(Numeric(5, 2))
    ai_note: Mapped[str | None] = mapped_column(Text)

    # 사용자 최종 확인
    confirmed_account_code: Mapped[str | None] = mapped_column(String(10))
    is_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    journal_entry_id: Mapped[int | None] = mapped_column(Integer)
    import_batch_id: Mapped[int | None] = mapped_column(Integer, index=True)
