"""카드매출·현금영수증 Pydantic 스키마."""

from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

SalesType = Literal["CARD", "CASH_RECEIPT"]


class SalesReceiptCreate(BaseModel):
    company_id: int
    sale_date: date
    sale_type: SalesType = "CARD"
    card_issuer: str | None = Field(default=None, max_length=50)
    counterparty: str | None = Field(default=None, max_length=100)
    approval_no: str | None = Field(default=None, max_length=40)
    supply_amount: Decimal | None = None
    vat_amount: Decimal | None = None
    total_amount: Decimal | None = None
    memo: str | None = Field(default=None, max_length=200)


class SalesReceiptRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    sale_date: date
    sale_type: str
    card_issuer: str | None = None
    counterparty: str | None = None
    approval_no: str | None = None
    supply_amount: Decimal
    vat_amount: Decimal
    total_amount: Decimal
    memo: str | None = None
    created_at: datetime


class SalesSide(BaseModel):
    count: int = 0
    supply: Decimal = Decimal(0)
    vat: Decimal = Decimal(0)
    total: Decimal = Decimal(0)


class SalesSummary(BaseModel):
    company_id: int
    company_name: str
    start_date: date
    end_date: date
    card: SalesSide  # 카드매출
    cash: SalesSide  # 현금영수증
    total_supply: Decimal
    total_vat: Decimal
    total_amount: Decimal
