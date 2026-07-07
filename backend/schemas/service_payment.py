"""프리랜서 사업소득 지급 관련 Pydantic 스키마."""

from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class FreelancerCreate(BaseModel):
    """프리랜서 등록."""

    company_id: int
    name: str = Field(max_length=50)
    payment_type: Literal["BUSINESS", "OTHER"] = "BUSINESS"
    bank_code: str | None = Field(default=None, max_length=10)


class FreelancerRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    name: str
    payment_type: str
    bank_code: str | None = None
    is_active: bool


class ServicePaymentCreate(BaseModel):
    """사업소득 지급 생성."""

    company_id: int
    freelancer_id: int
    payment_year: int = Field(ge=2000, le=2100)
    payment_month: int = Field(ge=1, le=12)
    payment_date: date
    project_name: str | None = Field(default=None, max_length=200)
    gross_amount: Decimal


class ServicePaymentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    freelancer_id: int
    payment_year: int
    payment_month: int
    payment_date: date
    project_name: str | None = None
    gross_amount: Decimal
    withholding_rate: Decimal
    withholding_tax: Decimal
    net_amount: Decimal
    status: str


class ServiceWithholdingSummary(BaseModel):
    """사업소득 원천세 집계."""

    company_id: int
    year: int
    month: int
    payment_count: int
    gross_total: Decimal
    withholding_total: Decimal
    net_total: Decimal
