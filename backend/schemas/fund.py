"""자금일보 Pydantic 스키마."""

from datetime import date, datetime, time
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Direction = Literal["IN", "OUT"]


class FundCreate(BaseModel):
    """자금 입출금 생성."""

    company_id: int
    account_id: int | None = None  # 소속 계좌
    txn_date: date  # 입출금일
    txn_time: time | None = None
    accrual_date: date | None = None  # 귀속일(미지정 시 입출금일과 동일 처리)
    currency: str = Field(max_length=10)  # 등록된 통화 코드
    direction: Direction
    amount: Decimal = Field(gt=0)
    category: str | None = Field(default=None, max_length=50)
    counterparty: str | None = Field(default=None, max_length=100)
    description: str | None = None
    tags: list[str] = Field(default_factory=list)


class FundUpdate(BaseModel):
    """자금 입출금 수정(전 필드 선택)."""

    account_id: int | None = None
    txn_date: date | None = None
    txn_time: time | None = None
    accrual_date: date | None = None
    currency: str | None = Field(default=None, max_length=10)
    direction: Direction | None = None
    amount: Decimal | None = Field(default=None, gt=0)
    category: str | None = Field(default=None, max_length=50)
    counterparty: str | None = Field(default=None, max_length=100)
    description: str | None = None
    tags: list[str] | None = None


class FundRead(BaseModel):
    """자금 입출금 응답."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    txn_date: date
    txn_time: time | None = None
    accrual_date: date | None = None
    currency: str
    direction: str
    amount: Decimal
    category: str | None = None
    category_edited: bool = False
    counterparty: str | None = None
    description: str | None = None
    tags: list[str] = Field(default_factory=list)
    is_card_candidate: bool = False
    matched_card_id: int | None = None
    account_id: int | None = None
    created_at: datetime


class FundCategoryCreate(BaseModel):
    """항목(분류) 생성."""

    company_id: int | None = None  # NULL = 공통
    group_name: str | None = Field(default=None, max_length=50)  # 대분류
    name: str = Field(max_length=50)  # 중분류(항목명)
    sort_order: int = 0


class FundCategoryUpdate(BaseModel):
    group_name: str | None = Field(default=None, max_length=50)
    name: str | None = Field(default=None, max_length=50)
    sort_order: int | None = None
    is_active: bool | None = None


class FundCategoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int | None = None
    group_name: str | None = None
    name: str
    sort_order: int
    is_active: bool


class CurrencyBalance(BaseModel):
    """통화별 잔액."""

    currency: str
    in_total: Decimal
    out_total: Decimal
    balance: Decimal


class FundAccountCreate(BaseModel):
    """자금 계좌 등록."""

    company_id: int
    name: str = Field(max_length=50)
    bank_name: str | None = Field(default=None, max_length=50)
    account_no: str | None = Field(default=None, max_length=50)
    currency: str = Field(default="KRW", max_length=10)
    bank_format_id: int | None = None
    sort_order: int = 0


class FundAccountUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=50)
    bank_name: str | None = Field(default=None, max_length=50)
    account_no: str | None = Field(default=None, max_length=50)
    currency: str | None = Field(default=None, max_length=10)
    bank_format_id: int | None = None
    sort_order: int | None = None
    is_active: bool | None = None


class FundAccountRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    name: str
    bank_name: str | None = None
    account_no: str | None = None
    currency: str
    bank_format_id: int | None = None
    sort_order: int
    is_active: bool


class AccountBalance(BaseModel):
    """계좌별 잔액."""

    account_id: int | None = None  # None = 미지정(계좌 없이 등록된 기존 거래)
    name: str
    bank_name: str | None = None
    currency: str
    in_total: Decimal
    out_total: Decimal
    balance: Decimal


class FundCurrencyCreate(BaseModel):
    """통화(화폐) 등록."""

    company_id: int | None = None  # NULL = 공통
    code: str = Field(max_length=10)
    label: str = Field(max_length=30)
    symbol: str | None = Field(default=None, max_length=8)
    decimals: int = Field(default=0, ge=0, le=18)
    sort_order: int = 100


class FundCurrencyUpdate(BaseModel):
    label: str | None = Field(default=None, max_length=30)
    symbol: str | None = Field(default=None, max_length=8)
    decimals: int | None = Field(default=None, ge=0, le=18)
    sort_order: int | None = None
    is_active: bool | None = None


class FundCurrencyRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int | None = None
    code: str
    label: str
    symbol: str | None = None
    decimals: int
    sort_order: int
    is_active: bool
