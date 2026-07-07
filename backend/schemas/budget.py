"""자금 운용안 Pydantic 스키마."""

from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class BudgetLineCreate(BaseModel):
    kind: str = Field(default="EXPENSE", max_length=10)  # INCOME | EXPENSE
    category: str | None = Field(default=None, max_length=50)  # 분류
    item: str | None = Field(default=None, max_length=200)  # 항목
    content: str | None = Field(default=None, max_length=300)  # 내용
    memo: str | None = Field(default=None, max_length=300)  # 메모
    amounts: list[float] = Field(default_factory=list)
    sort_order: int = 0


class BudgetLineUpdate(BaseModel):
    kind: str | None = Field(default=None, max_length=10)
    category: str | None = Field(default=None, max_length=50)
    item: str | None = Field(default=None, max_length=200)
    content: str | None = Field(default=None, max_length=300)
    memo: str | None = Field(default=None, max_length=300)
    amounts: list[float] | None = None
    sort_order: int | None = None


class BudgetLineRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    plan_id: int
    kind: str
    category: str | None = None
    item: str | None = None
    content: str | None = None
    memo: str | None = None
    amounts: list[float] = Field(default_factory=list)
    sort_order: int


class BudgetPlanCreate(BaseModel):
    company_id: int
    name: str = Field(max_length=100)
    currency: str = Field(default="KRW", max_length=10)
    fx_rate: Decimal | None = None
    carryover: Decimal = Decimal(0)
    periods: list[str] = Field(default_factory=list)


class BudgetPlanUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=100)
    currency: str | None = Field(default=None, max_length=10)
    fx_rate: Decimal | None = None
    carryover: Decimal | None = None
    periods: list[str] | None = None
    category_order: list[str] | None = None
    sort_order: int | None = None


class BudgetPlanRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    name: str
    currency: str
    fx_rate: Decimal | None = None
    carryover: Decimal = Decimal(0)
    periods: list[str] = Field(default_factory=list)
    category_order: list[str] = Field(default_factory=list)
    sort_order: int
    lines: list[BudgetLineRead] = Field(default_factory=list)
