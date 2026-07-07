"""토큰 지갑·이체 Pydantic 스키마."""

from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class TokenWalletCreate(BaseModel):
    company_id: int
    name: str = Field(max_length=100)
    purpose: str | None = Field(default=None, max_length=100)
    address: str | None = Field(default=None, max_length=80)
    token_symbol: str = Field(default="TOKEN", max_length=20)
    tier: str | None = Field(default=None, max_length=20)
    allocated_amount: Decimal = Decimal(0)
    burned_amount: Decimal = Decimal(0)
    opening_balance: Decimal = Decimal(0)
    lock_policy: str | None = Field(default=None, max_length=200)
    monthly_unlock_amount: Decimal | None = None
    alloc_date: date | None = None
    memo: str | None = None


class TokenWalletUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=100)
    purpose: str | None = Field(default=None, max_length=100)
    address: str | None = Field(default=None, max_length=80)
    token_symbol: str | None = Field(default=None, max_length=20)
    tier: str | None = Field(default=None, max_length=20)
    allocated_amount: Decimal | None = None
    burned_amount: Decimal | None = None
    opening_balance: Decimal | None = None
    lock_policy: str | None = Field(default=None, max_length=200)
    monthly_unlock_amount: Decimal | None = None
    alloc_date: date | None = None
    memo: str | None = None
    is_active: bool | None = None


class TokenWalletRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    name: str
    purpose: str | None = None
    address: str | None = None
    token_symbol: str
    tier: str | None = None
    allocated_amount: Decimal
    burned_amount: Decimal
    opening_balance: Decimal
    lock_policy: str | None = None
    monthly_unlock_amount: Decimal | None = None
    alloc_date: date | None = None
    memo: str | None = None
    is_active: bool
    created_at: datetime
    # 계산값(목록 조회 시 채워짐)
    balance: Decimal = Decimal(0)
    in_total: Decimal = Decimal(0)
    out_total: Decimal = Decimal(0)


class TokenTransferCreate(BaseModel):
    company_id: int
    token_symbol: str = Field(default="TOKEN", max_length=20)
    txn_date: date
    from_wallet_id: int | None = None
    to_wallet_id: int | None = None
    from_external: str | None = Field(default=None, max_length=120)
    to_external: str | None = Field(default=None, max_length=120)
    amount: Decimal = Field(gt=0)
    reason: str = Field(max_length=300)
    tx_hash: str | None = Field(default=None, max_length=100)
    memo: str | None = None


class TokenTransferUpdate(BaseModel):
    txn_date: date | None = None
    from_wallet_id: int | None = None
    to_wallet_id: int | None = None
    from_external: str | None = Field(default=None, max_length=120)
    to_external: str | None = Field(default=None, max_length=120)
    amount: Decimal | None = Field(default=None, gt=0)
    reason: str | None = Field(default=None, max_length=300)
    tx_hash: str | None = Field(default=None, max_length=100)
    memo: str | None = None


class TokenTransferRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    token_symbol: str
    txn_date: date
    from_wallet_id: int | None = None
    to_wallet_id: int | None = None
    from_external: str | None = None
    to_external: str | None = None
    amount: Decimal
    reason: str
    tx_hash: str | None = None
    memo: str | None = None
    created_at: datetime
    # 표시용(목록 조회 시 채워짐)
    from_label: str | None = None
    to_label: str | None = None
