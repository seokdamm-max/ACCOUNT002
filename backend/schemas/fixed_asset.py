"""고정자산/감가상각 Pydantic 스키마."""

from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class FixedAssetCreate(BaseModel):
    company_id: int
    name: str = Field(max_length=100)
    asset_account_code: str = Field(max_length=10)
    acquisition_date: date
    acquisition_cost: Decimal = Field(gt=0)
    salvage_value: Decimal = Decimal(0)
    useful_life_years: int = Field(ge=1, le=100)
    method: str = "STRAIGHT_LINE"
    memo: str | None = Field(default=None, max_length=200)


class FixedAssetUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=100)
    asset_account_code: str | None = Field(default=None, max_length=10)
    acquisition_date: date | None = None
    acquisition_cost: Decimal | None = Field(default=None, gt=0)
    salvage_value: Decimal | None = None
    useful_life_years: int | None = Field(default=None, ge=1, le=100)
    method: str | None = None
    memo: str | None = Field(default=None, max_length=200)
    disposed_date: date | None = None
    is_active: bool | None = None


class FixedAssetRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    name: str
    asset_account_code: str
    acquisition_date: date
    acquisition_cost: Decimal
    salvage_value: Decimal
    useful_life_years: int
    method: str
    memo: str | None = None
    disposed_date: date | None = None
    is_active: bool
    created_at: datetime


class DepreciationRow(BaseModel):
    asset_id: int
    name: str
    asset_account_code: str
    acquisition_date: date
    acquisition_cost: Decimal
    salvage_value: Decimal
    useful_life_years: int
    monthly_depreciation: Decimal
    depreciation_this_year: Decimal  # 당기 상각비
    accumulated_depreciation: Decimal  # 감가상각누계액
    book_value: Decimal  # 장부가액
    fully_depreciated: bool


class DepreciationSummary(BaseModel):
    company_id: int
    company_name: str
    year: int
    rows: list[DepreciationRow]
    total_cost: Decimal
    total_depreciation_this_year: Decimal
    total_accumulated: Decimal
    total_book_value: Decimal
