"""자금일보 — 자금 입출금 내역 (fund_transactions).

업체별로 통화(KRW/USD/USDT)별 입금(IN)/출금(OUT)을 기록한다.
잔액 = 통화별 sum(IN) - sum(OUT). USDT 등 코인 소수점 대응 위해 Numeric(20,8).
"""

from datetime import date, time

from sqlalchemy import JSON, Boolean, Date, ForeignKey, Integer, Numeric, String, Text, Time
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class FundTransaction(IntPkMixin, TimestampMixin, Base):
    """자금 입출금 1건."""

    __tablename__ = "fund_transactions"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    # 소속 계좌(여러 계좌 분리·잔액집계용). 기존 데이터/미지정은 NULL.
    account_id: Mapped[int | None] = mapped_column(
        ForeignKey("fund_accounts.id"), index=True
    )
    txn_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)  # 입출금일(은행 실제 일자)
    txn_time: Mapped[time | None] = mapped_column(Time)  # 거래 시각(같은 날 순서 보존)
    accrual_date: Mapped[date | None] = mapped_column(Date, index=True)  # 귀속일(회계 귀속, 기본=입출금일)
    currency: Mapped[str] = mapped_column(String(10), nullable=False)  # KRW | USD | USDT
    direction: Mapped[str] = mapped_column(String(3), nullable=False)  # IN | OUT
    amount: Mapped[float] = mapped_column(Numeric(20, 8), nullable=False)
    category: Mapped[str | None] = mapped_column(String(50))  # 항목(분류)
    # 항목을 사용자가 직접 수정한 적이 있는지(자동 분류와 구분 + 색상 표시용)
    category_edited: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    counterparty: Mapped[str | None] = mapped_column(String(100))  # 거래처/지갑 등
    description: Mapped[str | None] = mapped_column(Text)  # 메모
    tags: Mapped[list] = mapped_column(JSON, default=list)  # 자유 태그(정기결제 등)
    # 카드-통장 매칭용
    is_card_candidate: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)  # 체크카드 후보
    matched_card_id: Mapped[int | None] = mapped_column(Integer)  # 매칭된 CardUsage id
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
