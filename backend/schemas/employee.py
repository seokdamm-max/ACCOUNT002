"""직원 관련 Pydantic 스키마 (PII 암호화 필드 제외)."""

from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

EmpType = Literal["FULL_TIME", "PART_TIME", "CONTRACT"]


class EmployeeCreate(BaseModel):
    """직원 생성 요청."""

    company_id: int
    emp_no: str | None = Field(default=None, max_length=20)  # 미입력 시 자동 할당(업체코드+순번)
    name: str = Field(max_length=50)
    department: str | None = Field(default=None, max_length=50)
    position: str | None = Field(default=None, max_length=50)
    emp_type: EmpType
    join_date: date
    base_salary: Decimal
    meal_allowance: Decimal = Decimal(0)
    transport_allowance: Decimal = Decimal(0)
    other_allowance: Decimal = Decimal(0)
    national_pension: bool = True
    health_insurance: bool = True
    employment_ins: bool = True
    accident_ins: bool = True
    bank_code: str | None = Field(default=None, max_length=10)
    tax_exempt_yn: bool = False
    dependents: int = 1


class EmployeeUpdate(BaseModel):
    """직원 부분 수정 요청 (전 필드 선택)."""

    name: str | None = Field(default=None, max_length=50)
    department: str | None = Field(default=None, max_length=50)
    position: str | None = Field(default=None, max_length=50)
    emp_type: EmpType | None = None
    join_date: date | None = None
    resign_date: date | None = None
    base_salary: Decimal | None = None
    meal_allowance: Decimal | None = None
    transport_allowance: Decimal | None = None
    other_allowance: Decimal | None = None
    national_pension: bool | None = None
    health_insurance: bool | None = None
    employment_ins: bool | None = None
    accident_ins: bool | None = None
    bank_code: str | None = Field(default=None, max_length=10)
    tax_exempt_yn: bool | None = None
    dependents: int | None = None
    is_active: bool | None = None


class EmployeeRead(BaseModel):
    """직원 응답."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    emp_no: str
    name: str
    department: str | None = None
    position: str | None = None
    emp_type: str
    join_date: date
    resign_date: date | None = None
    base_salary: Decimal
    meal_allowance: Decimal
    transport_allowance: Decimal
    other_allowance: Decimal
    national_pension: bool
    health_insurance: bool
    employment_ins: bool
    accident_ins: bool
    bank_code: str | None = None
    tax_exempt_yn: bool
    dependents: int
    is_active: bool
    created_at: datetime


class InsuranceReportLine(BaseModel):
    """4대보험 취득/상실 신고 대상 1행."""

    employee_id: int
    emp_no: str
    name: str
    department: str | None = None
    position: str | None = None
    emp_type: str
    report_type: Literal["ACQUISITION", "LOSS"]  # 취득 | 상실
    report_date: date  # 취득=입사일 / 상실=퇴사일
    monthly_salary: Decimal  # 보수월액(기본급+수당)
    resident_reg_no: str | None = None  # 복호화(미등록 시 None)
    national_pension: bool
    health_insurance: bool
    employment_ins: bool
    accident_ins: bool


class InsuranceReport(BaseModel):
    """4대보험 취득/상실 신고서(기간 내 입·퇴사자)."""

    company_id: int
    company_name: str
    biz_reg_no: str | None = None
    start_date: date
    end_date: date
    acquisitions: list[InsuranceReportLine]  # 취득(입사)
    losses: list[InsuranceReportLine]  # 상실(퇴사)


class SeveranceLine(BaseModel):
    """직원 1인 퇴직급여 추계."""

    employee_id: int
    emp_no: str
    name: str
    department: str | None = None
    join_date: date
    reference_date: date  # 추계 기준일(재직=as_of, 퇴직=퇴사일)
    tenure_days: int  # 재직일수
    tenure_years: float  # 근속연수
    avg_monthly_wage: Decimal  # 평균임금(월)
    wage_source: str  # PAYROLL_3M(최근3개월 급여평균) | EMPLOYEE_BASE(기본급+수당)
    severance_estimate: Decimal  # 퇴직급여 추계
    eligible: bool  # 1년 이상 근속 여부


class SeveranceReport(BaseModel):
    """퇴직급여 충당 추계(재직 직원)."""

    company_id: int
    company_name: str
    as_of: date
    lines: list[SeveranceLine]
    total_estimate: Decimal
