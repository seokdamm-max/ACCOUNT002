"""세무 일정 Pydantic 스키마."""

from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class TaxScheduleRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int | None = None
    schedule_type: str
    tax_year: int
    due_date: date
    estimated_amount: Decimal | None = None
    actual_amount: Decimal | None = None
    status: str
    filed_date: date | None = None
    notes: str | None = None


class AlertItem(BaseModel):
    """마감 임박 알림 항목."""

    id: int
    company_id: int | None = None
    schedule_type: str
    due_date: date
    days_left: int
    alert_level: str  # D-7 | D-3 | D-1
    notes: str | None = None


class GenerateRequest(BaseModel):
    year: int = Field(ge=2000, le=2100)


class GenerateResult(BaseModel):
    year: int
    inserted: int
    total_template: int


class FileResult(BaseModel):
    id: int
    status: str
    filed_date: date
