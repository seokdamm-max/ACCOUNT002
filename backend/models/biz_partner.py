"""거래처 모델 (biz_partners) — 세금계산서 작성 시 선택할 거래처.

company_id NULL = 전체 공통.
"""

from sqlalchemy import Boolean, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class BizPartner(IntPkMixin, TimestampMixin, Base):
    """거래처(매출처/매입처)."""

    __tablename__ = "biz_partners"

    company_id: Mapped[int | None] = mapped_column(
        ForeignKey("companies.id"), index=True
    )  # NULL = 공통
    biz_no: Mapped[str | None] = mapped_column(String(10), index=True)  # 사업자번호
    name: Mapped[str] = mapped_column(String(100), nullable=False)  # 상호
    ceo_name: Mapped[str | None] = mapped_column(String(50))  # 대표자
    biz_item: Mapped[str | None] = mapped_column(String(100))  # 업태/종목
    email: Mapped[str | None] = mapped_column(String(100))
    phone: Mapped[str | None] = mapped_column(String(30))
    memo: Mapped[str | None] = mapped_column(String(200))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[int | None] = mapped_column(Integer)
