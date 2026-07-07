"""SQLAlchemy 2.0 선언적 베이스 + 공통 컬럼.

Alembic autogenerate 의 대상이 되는 `Base.metadata` 를 제공한다.
구체적인 테이블 모델은 Task 1-2 에서 이 Base 를 상속해 추가한다.
"""

from datetime import datetime

from sqlalchemy import DateTime, Integer, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    """모든 ORM 모델의 베이스 클래스."""


class TimestampMixin:
    """생성 시각을 자동 기록하는 공통 믹스인."""

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class IntPkMixin:
    """정수 자동증가 기본키 공통 믹스인."""

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
