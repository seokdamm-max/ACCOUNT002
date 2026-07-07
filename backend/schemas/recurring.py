"""정기결제 규칙 Pydantic 스키마."""

from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Direction = Literal["IN", "OUT"]
Period = Literal["MONTHLY", "WEEKLY", "YEARLY"]


class RecurringCreate(BaseModel):
    company_id: int
    name: str = Field(max_length=100)
    direction: Direction
    currency: str = Field(default="KRW", max_length=10)
    amount: Decimal = Field(gt=0)
    category: str | None = Field(default=None, max_length=50)
    counterparty: str | None = Field(default=None, max_length=100)
    period: Period = "MONTHLY"
    anchor_day: int | None = Field(default=None, ge=1, le=31)  # 매월 결제일
    weekday: int | None = Field(default=None, ge=0, le=6)  # 매주 0(월)~6(일)
    start_date: date
    end_date: date | None = None
    source_txn_id: int | None = None


class RecurringUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=100)
    direction: Direction | None = None
    currency: str | None = Field(default=None, max_length=10)
    amount: Decimal | None = Field(default=None, gt=0)
    category: str | None = Field(default=None, max_length=50)
    counterparty: str | None = Field(default=None, max_length=100)
    period: Period | None = None
    anchor_day: int | None = Field(default=None, ge=1, le=31)
    weekday: int | None = Field(default=None, ge=0, le=6)
    start_date: date | None = None
    end_date: date | None = None
    is_active: bool | None = None


class RecurringRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    name: str
    direction: str
    currency: str
    amount: Decimal
    category: str | None = None
    counterparty: str | None = None
    period: str
    anchor_day: int | None = None
    weekday: int | None = None
    start_date: date
    end_date: date | None = None
    is_active: bool
