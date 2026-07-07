"""자금 운용안(예산 집행 계획) 모델 — budget_plans / budget_lines.

업체별로 월별 예산 계획을 관리한다. 계산값(총사용·예상잔액·소계)은 저장하지 않고
조회 시 프론트에서 산출한다.
"""

from sqlalchemy import JSON, ForeignKey, Integer, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class BudgetPlan(IntPkMixin, TimestampMixin, Base):
    """자금 운용안(하나의 안)."""

    __tablename__ = "budget_plans"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    currency: Mapped[str] = mapped_column(String(10), default="KRW", nullable=False)  # KRW | USD
    fx_rate: Mapped[float | None] = mapped_column(Numeric(12, 4))  # USD 플랜 원화 환산용
    carryover: Mapped[float] = mapped_column(Numeric(20, 2), default=0)  # 이월
    periods: Mapped[list] = mapped_column(JSON, default=list)  # ["2026-01", ...]
    category_order: Mapped[list] = mapped_column(JSON, default=list)  # 분류 표시 순서(사용자 지정)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    created_by: Mapped[int | None] = mapped_column(Integer)


class BudgetLine(IntPkMixin, Base):
    """예산 라인(항목별 월별 금액)."""

    __tablename__ = "budget_lines"

    plan_id: Mapped[int] = mapped_column(
        ForeignKey("budget_plans.id"), nullable=False, index=True
    )
    kind: Mapped[str] = mapped_column(String(10), default="EXPENSE", nullable=False)  # INCOME | EXPENSE
    category: Mapped[str | None] = mapped_column(String(50))  # 분류(대분류)
    item: Mapped[str | None] = mapped_column(String(200))  # 항목
    content: Mapped[str | None] = mapped_column(String(300))  # 내용
    memo: Mapped[str | None] = mapped_column(String(300))  # 메모
    amounts: Mapped[list] = mapped_column(JSON, default=list)  # periods 정렬 금액
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
