"""은행 양식 모델 (bank_formats) — 통장/외환 엑셀 컬럼 매핑 등록.

은행별로 컬럼명(헤더 텍스트)을 등록해두면 자금일보 가져오기에서
해당 은행을 선택해 정확히 매핑할 수 있다. company_id NULL = 전체 공통.
"""

from sqlalchemy import Boolean, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class BankFormat(IntPkMixin, TimestampMixin, Base):
    """은행별 엑셀 컬럼 매핑(헤더 텍스트 기준)."""

    __tablename__ = "bank_formats"

    company_id: Mapped[int | None] = mapped_column(
        ForeignKey("companies.id"), index=True
    )  # NULL = 공통
    bank_name: Mapped[str] = mapped_column(String(50), nullable=False)
    default_currency: Mapped[str] = mapped_column(String(10), default="KRW")
    header_keyword: Mapped[str | None] = mapped_column(String(100))  # 헤더 행 식별용(선택)
    # 각 필드를 식별하는 헤더 텍스트(부분일치)
    col_date: Mapped[str | None] = mapped_column(String(50))
    col_in: Mapped[str | None] = mapped_column(String(50))
    col_out: Mapped[str | None] = mapped_column(String(50))
    col_amount: Mapped[str | None] = mapped_column(String(50))
    col_direction: Mapped[str | None] = mapped_column(String(50))
    col_counterparty: Mapped[str | None] = mapped_column(String(50))
    col_memo: Mapped[str | None] = mapped_column(String(50))
    col_currency: Mapped[str | None] = mapped_column(String(50))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[int | None] = mapped_column(Integer)
