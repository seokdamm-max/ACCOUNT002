"""환율 캐시 모델 (fx_rates) — 일별 USD/KRW.

무료 환율 API(frankfurter.app, ECB 기준)에서 받아 캐시한다. USDT는 USD로 간주.
"""

from datetime import date

from sqlalchemy import Date, Numeric
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class FxRate(IntPkMixin, TimestampMixin, Base):
    """일별 USD→KRW 환율."""

    __tablename__ = "fx_rates"

    rate_date: Mapped[date] = mapped_column(Date, nullable=False, unique=True, index=True)
    usd_krw: Mapped[float] = mapped_column(Numeric(12, 4), nullable=False)
