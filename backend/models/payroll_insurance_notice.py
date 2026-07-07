"""4대보험 통지서(공단 EDI) 첨부·파싱 모델 (payroll_insurance_notices).

건강보험/국민연금/고용보험/산재보험 개별 통지서(EDI 엑셀)를 회사·연월·보험종류별로
첨부하고, 파싱한 직원별 보험료를 저장한다. '반영' 시 급여대장(payroll_records)에 기입.
"""

from sqlalchemy import Boolean, ForeignKey, Integer, SmallInteger, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin

# 보험 종류 코드
INSURANCE_TYPES = ("NP", "HI", "EI", "AI")  # 국민연금 | 건강보험(+장기요양) | 고용보험 | 산재보험


class PayrollInsuranceNotice(IntPkMixin, TimestampMixin, Base):
    """4대보험 통지서(EDI) 1건(회사·연월·보험종류)."""

    __tablename__ = "payroll_insurance_notices"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    pay_year: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    pay_month: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    insurance_type: Mapped[str] = mapped_column(String(4), nullable=False)  # NP|HI|EI|AI

    orig_name: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_name: Mapped[str] = mapped_column(String(255), nullable=False)
    mime: Mapped[str | None] = mapped_column(String(100))
    size: Mapped[int] = mapped_column(Integer, default=0)

    # 파싱된 직원별 보험료 행: [{name, employee_id, ee, er, ltc_ee, ltc_er}]
    parsed: Mapped[list | None] = mapped_column(JSONB)
    matched_count: Mapped[int] = mapped_column(Integer, default=0)  # 직원 매칭 성공 수
    total_count: Mapped[int] = mapped_column(Integer, default=0)  # 파싱 행 수
    applied: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    uploaded_by: Mapped[int | None] = mapped_column(Integer)
