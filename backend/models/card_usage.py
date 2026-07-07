"""카드 사용내역(지출) 모델 (card_usages).

카드사 승인내역을 적재해, 통장(자금일보) 출금건과 매칭하여 이중계상을 방지한다.
SalesReceipt(매출)와 별개인 '지출' 테이블.
"""

from datetime import date

from sqlalchemy import Date, ForeignKey, Integer, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class CardUsage(IntPkMixin, TimestampMixin, Base):
    """카드 승인(사용) 1건."""

    __tablename__ = "card_usages"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    card_type: Mapped[str] = mapped_column(String(10), default="DEBIT", nullable=False)  # CREDIT | DEBIT
    usage_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)  # 승인일
    card_issuer: Mapped[str | None] = mapped_column(String(50))  # 카드사
    card_last4: Mapped[str | None] = mapped_column(String(4))  # 카드 뒤 4자리
    merchant: Mapped[str | None] = mapped_column(String(200))  # 가맹점명
    amount: Mapped[float] = mapped_column(Numeric(15, 2), nullable=False)
    approval_no: Mapped[str | None] = mapped_column(String(40))  # 승인번호
    category: Mapped[str | None] = mapped_column(String(50))  # 항목(분류)
    memo: Mapped[str | None] = mapped_column(String(300))
    # UNMATCHED | MATCHED | PENDING(신용카드 결제대기)
    match_status: Mapped[str] = mapped_column(String(20), default="UNMATCHED", nullable=False)
    matched_fund_txn_id: Mapped[int | None] = mapped_column(Integer)  # 매칭된 자금일보 거래
    created_by: Mapped[int | None] = mapped_column(Integer)
