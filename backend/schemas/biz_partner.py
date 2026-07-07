"""거래처 Pydantic 스키마."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class BizPartnerCreate(BaseModel):
    company_id: int | None = None  # NULL = 공통
    biz_no: str | None = Field(default=None, max_length=10)
    name: str = Field(max_length=100)
    ceo_name: str | None = Field(default=None, max_length=50)
    biz_item: str | None = Field(default=None, max_length=100)
    email: str | None = Field(default=None, max_length=100)
    phone: str | None = Field(default=None, max_length=30)
    memo: str | None = Field(default=None, max_length=200)


class BizPartnerUpdate(BaseModel):
    biz_no: str | None = Field(default=None, max_length=10)
    name: str | None = Field(default=None, max_length=100)
    ceo_name: str | None = Field(default=None, max_length=50)
    biz_item: str | None = Field(default=None, max_length=100)
    email: str | None = Field(default=None, max_length=100)
    phone: str | None = Field(default=None, max_length=30)
    memo: str | None = Field(default=None, max_length=200)
    is_active: bool | None = None


class BizPartnerRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int | None = None
    biz_no: str | None = None
    name: str
    ceo_name: str | None = None
    biz_item: str | None = None
    email: str | None = None
    phone: str | None = None
    memo: str | None = None
    is_active: bool
    created_at: datetime
