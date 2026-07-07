"""월간 마감 자료 체크리스트/첨부 Pydantic 스키마."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class AttachmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    orig_name: str
    mime: str | None = None
    size: int
    created_at: datetime


class ChecklistItemCreate(BaseModel):
    """커스텀 체크리스트 항목 추가."""

    company_id: int
    year: int = Field(ge=2000, le=2100)
    month: int = Field(ge=1, le=12)
    title: str = Field(max_length=100)
    doc_type: str = Field(default="ETC", max_length=30)


class ChecklistItemUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=100)
    status: str | None = Field(default=None, max_length=12)  # PENDING|RECEIVED|NA
    memo: str | None = Field(default=None, max_length=300)


class ChecklistItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    year: int
    month: int
    doc_type: str
    title: str
    status: str
    memo: str | None = None
    is_default: bool
    sort_order: int
    attachments: list[AttachmentRead] = []
