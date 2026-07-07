"""은행 양식 Pydantic 스키마."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Currency = Literal["KRW", "USD", "USDT"]


class BankFormatBase(BaseModel):
    bank_name: str = Field(max_length=50)
    default_currency: Currency = "KRW"
    header_keyword: str | None = Field(default=None, max_length=100)
    col_date: str | None = Field(default=None, max_length=50)
    col_in: str | None = Field(default=None, max_length=50)
    col_out: str | None = Field(default=None, max_length=50)
    col_amount: str | None = Field(default=None, max_length=50)
    col_direction: str | None = Field(default=None, max_length=50)
    col_counterparty: str | None = Field(default=None, max_length=50)
    col_memo: str | None = Field(default=None, max_length=50)
    col_currency: str | None = Field(default=None, max_length=50)


class BankFormatCreate(BankFormatBase):
    company_id: int | None = None  # NULL = 공통


class BankFormatUpdate(BaseModel):
    bank_name: str | None = Field(default=None, max_length=50)
    default_currency: Currency | None = None
    header_keyword: str | None = Field(default=None, max_length=100)
    col_date: str | None = Field(default=None, max_length=50)
    col_in: str | None = Field(default=None, max_length=50)
    col_out: str | None = Field(default=None, max_length=50)
    col_amount: str | None = Field(default=None, max_length=50)
    col_direction: str | None = Field(default=None, max_length=50)
    col_counterparty: str | None = Field(default=None, max_length=50)
    col_memo: str | None = Field(default=None, max_length=50)
    col_currency: str | None = Field(default=None, max_length=50)
    is_active: bool | None = None


class BankFormatRead(BankFormatBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int | None = None
    is_active: bool
    created_at: datetime
