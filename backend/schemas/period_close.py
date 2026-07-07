"""월마감 Pydantic 스키마."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class PeriodCloseRequest(BaseModel):
    """마감/재오픈 요청."""

    company_id: int
    year: int = Field(ge=2000, le=2100)
    month: int = Field(ge=1, le=12)
    memo: str | None = Field(default=None, max_length=200)


class PeriodCloseRead(BaseModel):
    """마감 상태 응답."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    year: int
    month: int
    is_closed: bool
    closed_by: int | None = None
    memo: str | None = None
    created_at: datetime
