"""직원 모델 (employees)."""

from datetime import date

from sqlalchemy import Boolean, Date, ForeignKey, Numeric, SmallInteger, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class Employee(IntPkMixin, TimestampMixin, Base):
    """사업체 소속 직원 + 급여·4대보험 가입 정보."""

    __tablename__ = "employees"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    emp_no: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(50), nullable=False)
    department: Mapped[str | None] = mapped_column(String(50))
    position: Mapped[str | None] = mapped_column(String(50))
    emp_type: Mapped[str] = mapped_column(String(20), nullable=False)  # FULL_TIME|PART_TIME|CONTRACT
    join_date: Mapped[date] = mapped_column(Date, nullable=False)
    resign_date: Mapped[date | None] = mapped_column(Date)

    # 급여 정보
    base_salary: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)
    meal_allowance: Mapped[float] = mapped_column(Numeric(10, 2), default=0)
    transport_allowance: Mapped[float] = mapped_column(Numeric(10, 2), default=0)
    other_allowance: Mapped[float] = mapped_column(Numeric(10, 2), default=0)

    # 4대보험 가입 여부
    national_pension: Mapped[bool] = mapped_column(Boolean, default=True)
    health_insurance: Mapped[bool] = mapped_column(Boolean, default=True)
    employment_ins: Mapped[bool] = mapped_column(Boolean, default=True)
    accident_ins: Mapped[bool] = mapped_column(Boolean, default=True)

    # 암호화 저장 필드 (실제 AES 암호화는 utils/encryption.py 에서 적용 예정)
    resident_reg_no_enc: Mapped[str | None] = mapped_column(Text)
    bank_code: Mapped[str | None] = mapped_column(String(10))
    bank_account_enc: Mapped[str | None] = mapped_column(Text)

    tax_exempt_yn: Mapped[bool] = mapped_column(Boolean, default=False)
    dependents: Mapped[int] = mapped_column(SmallInteger, default=1)  # 부양가족 수
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
