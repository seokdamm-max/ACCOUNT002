"""세금계산서 Pydantic 스키마."""

from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

InvoiceType = Literal["ISSUE", "RECEIVE"]
TradeType = Literal["TAXABLE", "ZERO", "EXEMPT"]


class TaxInvoiceCreate(BaseModel):
    """세금계산서 생성. tax_amount 생략 시 자동 계산."""

    company_id: int
    invoice_type: InvoiceType
    trade_type: TradeType = "TAXABLE"
    issue_date: date
    supply_amount: Decimal
    tax_amount: Decimal | None = None
    counterpart_biz_no: str | None = Field(default=None, max_length=10)
    counterpart_name: str | None = Field(default=None, max_length=100)
    invoice_no: str | None = Field(default=None, max_length=24)
    items: dict | None = None


class TaxInvoiceUpdate(BaseModel):
    """부분 수정 (금액/유형/상태)."""

    trade_type: TradeType | None = None
    issue_date: date | None = None
    supply_amount: Decimal | None = None
    tax_amount: Decimal | None = None
    counterpart_biz_no: str | None = Field(default=None, max_length=10)
    counterpart_name: str | None = Field(default=None, max_length=100)
    invoice_no: str | None = Field(default=None, max_length=24)
    status: str | None = Field(default=None, max_length=20)  # DRAFT|ISSUED|...


class TaxInvoiceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    invoice_no: str | None = None
    invoice_type: str
    trade_type: str
    issue_date: date
    supply_amount: Decimal
    tax_amount: Decimal
    total_amount: Decimal
    counterpart_biz_no: str | None = None
    counterpart_name: str | None = None
    journal_entry_id: int | None = None
    status: str


class UnissuedWarning(BaseModel):
    """미발행(DRAFT 매출) 경고."""

    id: int
    company_id: int
    issue_date: date
    counterpart_name: str | None = None
    total_amount: Decimal
    deadline: date
    days_left: int
    overdue: bool
    imminent: bool  # days_left <= 7


class VatSide(BaseModel):
    """매출 또는 매입 한쪽의 부가세 집계."""

    taxable_supply: Decimal = Decimal(0)  # 과세 공급가액
    taxable_vat: Decimal = Decimal(0)  # 과세분 세액
    zero_supply: Decimal = Decimal(0)  # 영세율 공급가액
    exempt_supply: Decimal = Decimal(0)  # 면세 공급가액
    total_supply: Decimal = Decimal(0)  # 공급가액 합계(과세+영세+면세)
    total_vat: Decimal = Decimal(0)  # 세액 합계
    count: int = 0


class SimplifiedEstimate(BaseModel):
    """간이과세 추정 산식(업종별 부가가치율 적용 → 참고용)."""

    value_added_rate: Decimal  # 적용 부가가치율
    supply_with_vat: Decimal  # 공급대가(매출 합계금액)
    input_deduction: Decimal  # 매입세액공제(매입 공급가액 × 0.5%)
    estimated: Decimal  # 추정 납부세액


class VatSummary(BaseModel):
    """부가세 신고 집계 결과."""

    company_id: int
    company_name: str
    vat_type: str  # GENERAL | SIMPLIFIED | EXEMPT
    biz_type: str | None = None
    start_date: date
    end_date: date
    sales: VatSide
    purchase: VatSide
    output_vat: Decimal  # 매출세액
    input_vat: Decimal  # 매입세액
    payable: Decimal  # 납부(환급)세액. 음수면 환급
    simplified: SimplifiedEstimate | None = None
