"""급여 관련 Pydantic 스키마."""

from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class PayrollPeriodRequest(BaseModel):
    """계산/승인 공통 요청(회사·연월)."""

    company_id: int
    year: int = Field(ge=2000, le=2100)
    month: int = Field(ge=1, le=12)


class PayrollRead(BaseModel):
    """급여 레코드 응답."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    employee_id: int
    pay_year: int
    pay_month: int
    # 지급 항목 세부 (급여명세서용)
    base_salary: Decimal
    meal_allowance: Decimal
    transport_allowance: Decimal
    other_allowance: Decimal
    overtime_pay: Decimal
    bonus: Decimal
    gross_pay: Decimal
    income_tax: Decimal
    local_income_tax: Decimal
    national_pension_ee: Decimal
    health_insurance_ee: Decimal
    ltc_insurance_ee: Decimal
    employment_ins_ee: Decimal
    total_deduction: Decimal
    net_pay: Decimal
    national_pension_er: Decimal
    health_insurance_er: Decimal
    ltc_insurance_er: Decimal
    employment_ins_er: Decimal
    accident_ins_er: Decimal
    status: str
    is_manual: bool = False
    journal_entry_id: int | None = None
    paid_date: date | None = None
    created_at: datetime


class PayrollManualUpdate(BaseModel):
    """급여명세서 수동 수정(지급·공제 항목 개별 보정). 미지정 항목은 그대로 유지."""

    base_salary: Decimal | None = Field(default=None, ge=0)
    meal_allowance: Decimal | None = Field(default=None, ge=0)
    transport_allowance: Decimal | None = Field(default=None, ge=0)
    other_allowance: Decimal | None = Field(default=None, ge=0)
    overtime_pay: Decimal | None = Field(default=None, ge=0)
    bonus: Decimal | None = Field(default=None, ge=0)
    income_tax: Decimal | None = Field(default=None, ge=0)
    local_income_tax: Decimal | None = Field(default=None, ge=0)
    national_pension_ee: Decimal | None = Field(default=None, ge=0)
    health_insurance_ee: Decimal | None = Field(default=None, ge=0)
    ltc_insurance_ee: Decimal | None = Field(default=None, ge=0)
    employment_ins_ee: Decimal | None = Field(default=None, ge=0)


class PayrollCalcSummary(BaseModel):
    """일괄 계산 결과 요약."""

    company_id: int
    year: int
    month: int
    calculated: int  # 신규 계산
    updated: int  # 기존 DRAFT 갱신
    skipped: int  # APPROVED/PAID 보존
    records: list[PayrollRead]


class PayrollApproveResult(BaseModel):
    """승인 결과."""

    company_id: int
    year: int
    month: int
    approved_count: int
    journal_entry_id: int | None = None


class WithholdingSummary(BaseModel):
    """원천세(근로소득) 집계."""

    company_id: int
    year: int
    month: int
    employee_count: int
    income_tax: Decimal
    local_income_tax: Decimal
    total: Decimal


class YearEndLine(BaseModel):
    """연말정산 정산 1행(직원)."""

    employee_id: int
    emp_no: str
    name: str
    dependents: int
    gross_annual: Decimal  # 연간 총급여
    earned_income_deduction: Decimal  # 근로소득공제
    personal_deduction: Decimal  # 인적공제
    extra_income_deduction: Decimal  # 추가 소득공제(수동)
    tax_base: Decimal  # 과세표준
    computed_tax: Decimal  # 산출세액
    earned_tax_credit: Decimal  # 근로소득세액공제
    extra_tax_credit: Decimal  # 추가 세액공제(수동)
    decided_tax: Decimal  # 결정세액
    prepaid_tax: Decimal  # 기납부세액(원천징수)
    balance: Decimal  # 차감징수세액(+추가납부 / −환급)
    is_refund: bool


class YearEndReport(BaseModel):
    """연말정산 추계(근로소득)."""

    company_id: int
    company_name: str
    year: int
    lines: list[YearEndLine]
    total_decided: Decimal
    total_prepaid: Decimal
    total_balance: Decimal


class WithholdingItem(BaseModel):
    """원천세 지급명세 1행(직원 또는 프리랜서)."""

    person_id: int
    name: str
    code: str | None = None  # 사번 등 식별자
    gross: Decimal  # 총지급액
    income_tax: Decimal  # 소득세
    local_income_tax: Decimal  # 지방소득세
    total: Decimal  # 원천징수 합계


class WithholdingFilingSheet(BaseModel):
    """원천징수이행상황신고서 + 지급명세서(근로소득 + 사업소득)."""

    company_id: int
    company_name: str
    biz_reg_no: str | None = None
    year: int
    month: int
    due_date: date  # 신고·납부 기한(다음달 10일)
    # 근로소득(A01)
    earned_count: int
    earned_gross: Decimal
    earned_income_tax: Decimal
    earned_local_tax: Decimal
    earned_items: list[WithholdingItem]
    # 사업소득(3.3%)
    business_count: int
    business_gross: Decimal
    business_income_tax: Decimal
    business_local_tax: Decimal
    business_items: list[WithholdingItem]
    # 합계
    total_income_tax: Decimal
    total_local_tax: Decimal
    grand_total: Decimal


class InsuranceSummary(BaseModel):
    """4대보험 납부액 집계(직원/사업주)."""

    company_id: int
    year: int
    month: int
    employee_count: int
    national_pension: Decimal
    health_insurance: Decimal
    ltc_insurance: Decimal
    employment_ins: Decimal
    accident_ins: Decimal  # 사업주만
    employee_total: Decimal
    employer_total: Decimal
    grand_total: Decimal


class InsuranceNoticeRow(BaseModel):
    """통지서 파싱/편집 행(직원별 보험료)."""

    name: str
    rrn: str = ""
    employee_id: int | None = None
    matched: bool = False
    ee: float = 0
    er: float = 0
    ltc_ee: float = 0
    ltc_er: float = 0


class InsuranceNoticeRead(BaseModel):
    """4대보험 통지서 1건."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    pay_year: int
    pay_month: int
    insurance_type: str
    orig_name: str
    size: int
    matched_count: int
    total_count: int
    applied: bool
    parsed: list[InsuranceNoticeRow] = Field(default_factory=list)
    created_at: datetime


class InsuranceNoticeRowsUpdate(BaseModel):
    """미리보기 행 수정(사용자 검증/보정)."""

    rows: list[InsuranceNoticeRow]
