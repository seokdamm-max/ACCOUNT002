"""전표·장부(F6) Pydantic 스키마."""

from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

AccountType = Literal["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"]


# ---------- 계정과목 ----------

class AccountRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int | None = None  # None = 공통
    account_code: str
    account_name: str
    account_type: str
    parent_code: str | None = None
    is_active: bool


class AccountCreate(BaseModel):
    company_id: int
    account_code: str = Field(max_length=10)
    account_name: str = Field(max_length=100)
    account_type: AccountType
    parent_code: str | None = Field(default=None, max_length=10)


# ---------- 전표 ----------

class JournalLineIn(BaseModel):
    account_code: str = Field(max_length=10)
    account_name: str = Field(max_length=100)
    debit: Decimal = Decimal(0)
    credit: Decimal = Decimal(0)
    description: str | None = Field(default=None, max_length=200)


class JournalLineRead(JournalLineIn):
    model_config = ConfigDict(from_attributes=True)

    id: int
    line_no: int


class JournalEntryCreate(BaseModel):
    company_id: int
    entry_date: date
    description: str | None = Field(default=None, max_length=500)
    entry_type: str | None = Field(default=None, max_length=30)
    lines: list[JournalLineIn] = Field(min_length=2)


class JournalEntryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    entry_no: str
    entry_date: date
    description: str | None = None
    entry_type: str | None = None
    source_type: str | None = None
    status: str
    created_at: datetime
    lines: list[JournalLineRead] = []


# ---------- 장부 ----------

class LedgerRow(BaseModel):
    entry_id: int
    entry_no: str
    entry_date: date
    description: str | None = None
    debit: Decimal
    credit: Decimal
    balance: Decimal  # 누적(차변 − 대변)


class TrialBalanceRow(BaseModel):
    account_code: str
    account_name: str
    account_type: str | None = None
    debit: Decimal  # 차변 합계
    credit: Decimal  # 대변 합계
    balance: Decimal  # 차변 − 대변 (양수=차변잔액, 음수=대변잔액)
