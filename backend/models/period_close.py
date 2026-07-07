"""월마감/전기 잠금 모델 (period_closes).

회사·연월 단위로 마감하면 해당 기간의 전표·자금·세금계산서·급여 등
재무 기록을 더 이상 생성/수정/삭제할 수 없도록 잠근다.
"""

from sqlalchemy import (
    Boolean,
    ForeignKey,
    Integer,
    SmallInteger,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class PeriodClose(IntPkMixin, TimestampMixin, Base):
    """회사·연월 단위 마감 기록."""

    __tablename__ = "period_closes"
    __table_args__ = (
        UniqueConstraint("company_id", "year", "month", name="uq_period_close"),
    )

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    year: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    month: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    is_closed: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    closed_by: Mapped[int | None] = mapped_column(Integer)  # users.id
    memo: Mapped[str | None] = mapped_column(String(200))
