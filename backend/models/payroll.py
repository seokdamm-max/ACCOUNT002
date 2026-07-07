"""급여 대장 모델 (payroll_records)."""

from datetime import date

from sqlalchemy import (
    Boolean,
    Date,
    ForeignKey,
    Integer,
    Numeric,
    SmallInteger,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class PayrollRecord(IntPkMixin, TimestampMixin, Base):
    """월별 직원 급여 내역(지급/공제/사업주 부담)."""

    __tablename__ = "payroll_records"
    __table_args__ = (
        UniqueConstraint(
            "company_id",
            "employee_id",
            "pay_year",
            "pay_month",
            name="uq_payroll_company_emp_period",
        ),
    )

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    employee_id: Mapped[int] = mapped_column(
        ForeignKey("employees.id"), nullable=False, index=True
    )
    pay_year: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    pay_month: Mapped[int] = mapped_column(SmallInteger, nullable=False)

    # 지급 내역
    base_salary: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    meal_allowance: Mapped[float] = mapped_column(Numeric(10, 2), default=0)
    transport_allowance: Mapped[float] = mapped_column(Numeric(10, 2), default=0)
    other_allowance: Mapped[float] = mapped_column(Numeric(10, 2), default=0)
    overtime_pay: Mapped[float] = mapped_column(Numeric(10, 2), default=0)
    bonus: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    gross_pay: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)

    # 공제 내역 (직원 부담)
    income_tax: Mapped[float] = mapped_column(Numeric(10, 2), default=0)
    local_income_tax: Mapped[float] = mapped_column(Numeric(10, 2), default=0)  # 소득세 × 10%
    national_pension_ee: Mapped[float] = mapped_column(Numeric(10, 2), default=0)  # 4.5%
    health_insurance_ee: Mapped[float] = mapped_column(Numeric(10, 2), default=0)  # 3.545%
    ltc_insurance_ee: Mapped[float] = mapped_column(Numeric(10, 2), default=0)  # 장기요양
    employment_ins_ee: Mapped[float] = mapped_column(Numeric(10, 2), default=0)  # 0.9%
    total_deduction: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)
    net_pay: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)

    # 사업주 부담 (비용 계상용)
    national_pension_er: Mapped[float] = mapped_column(Numeric(10, 2), default=0)
    health_insurance_er: Mapped[float] = mapped_column(Numeric(10, 2), default=0)
    ltc_insurance_er: Mapped[float] = mapped_column(Numeric(10, 2), default=0)
    employment_ins_er: Mapped[float] = mapped_column(Numeric(10, 2), default=0)
    accident_ins_er: Mapped[float] = mapped_column(Numeric(10, 2), default=0)

    paid_date: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20), default="DRAFT")  # DRAFT|APPROVED|PAID
    # 사용자가 명세서를 직접 수정함 → 재계산 시 보존(덮어쓰지 않음)
    is_manual: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    journal_entry_id: Mapped[int | None] = mapped_column(Integer)
    created_by: Mapped[int | None] = mapped_column(Integer)
    approved_by: Mapped[int | None] = mapped_column(Integer)
