"""카드 사용내역 Pydantic 스키마."""

from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class CardUsageCreate(BaseModel):
    company_id: int
    card_type: str = Field(default="DEBIT", max_length=10)  # CREDIT | DEBIT
    usage_date: date
    card_issuer: str | None = Field(default=None, max_length=50)
    card_last4: str | None = Field(default=None, max_length=4)
    merchant: str | None = Field(default=None, max_length=200)
    amount: Decimal = Field(gt=0)
    approval_no: str | None = Field(default=None, max_length=40)
    category: str | None = Field(default=None, max_length=50)
    memo: str | None = Field(default=None, max_length=300)


class CardUsageUpdate(BaseModel):
    card_type: str | None = Field(default=None, max_length=10)
    usage_date: date | None = None
    card_issuer: str | None = Field(default=None, max_length=50)
    merchant: str | None = Field(default=None, max_length=200)
    amount: Decimal | None = Field(default=None, gt=0)
    approval_no: str | None = Field(default=None, max_length=40)
    category: str | None = Field(default=None, max_length=50)
    memo: str | None = Field(default=None, max_length=300)


class CardUsageRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    card_type: str
    usage_date: date
    card_issuer: str | None = None
    card_last4: str | None = None
    merchant: str | None = None
    amount: Decimal
    approval_no: str | None = None
    category: str | None = None
    memo: str | None = None
    match_status: str
    matched_fund_txn_id: int | None = None
    created_at: datetime
