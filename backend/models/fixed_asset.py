"""고정자산 모델 (fixed_assets) — 감가상각 대상 자산."""

from datetime import date

from sqlalchemy import Boolean, Date, ForeignKey, Integer, Numeric, SmallInteger, String
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class FixedAsset(IntPkMixin, TimestampMixin, Base):
    """감가상각 대상 고정자산(정액법)."""

    __tablename__ = "fixed_assets"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    asset_account_code: Mapped[str] = mapped_column(String(10), nullable=False)  # 0208/0212/0240 등
    acquisition_date: Mapped[date] = mapped_column(Date, nullable=False)
    acquisition_cost: Mapped[float] = mapped_column(Numeric(15, 2), nullable=False)
    salvage_value: Mapped[float] = mapped_column(Numeric(15, 2), default=0)  # 잔존가액
    useful_life_years: Mapped[int] = mapped_column(SmallInteger, nullable=False)  # 내용연수
    method: Mapped[str] = mapped_column(String(20), default="STRAIGHT_LINE")  # 정액법
    memo: Mapped[str | None] = mapped_column(String(200))
    disposed_date: Mapped[date | None] = mapped_column(Date)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[int | None] = mapped_column(Integer)
