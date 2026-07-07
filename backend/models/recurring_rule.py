"""정기결제 규칙 모델 (recurring_rules).

향후 자금 사용 예측의 근거. 업체별로 매월/매주/매년 반복되는 입·출(임대료·급여·구독 등)을
주기·금액으로 등록하고, 예측/런웨이 계산에 사용한다.
"""

from datetime import date

from sqlalchemy import Boolean, Date, ForeignKey, Integer, Numeric, SmallInteger, String
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class RecurringRule(IntPkMixin, TimestampMixin, Base):
    """정기 입·출 규칙(예측 엔진)."""

    __tablename__ = "recurring_rules"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)  # 예: 사무실 임대료
    direction: Mapped[str] = mapped_column(String(3), nullable=False)  # IN | OUT
    currency: Mapped[str] = mapped_column(String(10), nullable=False, default="KRW")
    amount: Mapped[float] = mapped_column(Numeric(20, 8), nullable=False)
    category: Mapped[str | None] = mapped_column(String(50))
    counterparty: Mapped[str | None] = mapped_column(String(100))
    period: Mapped[str] = mapped_column(String(10), nullable=False)  # MONTHLY|WEEKLY|YEARLY
    anchor_day: Mapped[int | None] = mapped_column(SmallInteger)  # 매월 결제일 1~31
    weekday: Mapped[int | None] = mapped_column(SmallInteger)  # 매주 0(월)~6(일)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date | None] = mapped_column(Date)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    source_txn_id: Mapped[int | None] = mapped_column(Integer)  # 어떤 거래에서 등록했는지(참고)
    created_by: Mapped[int | None] = mapped_column(Integer)
