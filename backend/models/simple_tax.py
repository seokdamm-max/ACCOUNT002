"""근로소득 간이세액표 적재 모델 (전국 공통, 업체 무관).

simple_tax_meta: 현재 적재된 표의 버전/메타 (단일 행, 재업로드 시 교체)
simple_tax_brackets: 월급여 구간별 부양가족 1~11 세액
"""

from sqlalchemy import JSON, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class SimpleTaxMeta(IntPkMixin, TimestampMixin, Base):
    """간이세액표 적재 메타(최신 1행)."""

    __tablename__ = "simple_tax_meta"

    version: Mapped[str] = mapped_column(String(50), nullable=False)  # 예: 2026.03.01
    row_count: Mapped[int] = mapped_column(Integer, default=0)
    base_10m: Mapped[list] = mapped_column(JSON)  # 10,000천원 기준 부양가족별 세액[11] (공식 base)
    uploaded_by: Mapped[int | None] = mapped_column(Integer)


class SimpleTaxBracket(IntPkMixin, Base):
    """월급여 구간(원) × 부양가족 1~11 세액."""

    __tablename__ = "simple_tax_brackets"

    salary_min: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    salary_max: Mapped[int] = mapped_column(Integer, nullable=False)
    taxes: Mapped[list] = mapped_column(JSON, nullable=False)  # 부양가족 1~11 세액[11]
