"""통장 임포트 관련 Pydantic 스키마."""

from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class UploadResult(BaseModel):
    """업로드(파싱+분류+저장) 결과 요약 — DEV_SPEC §8-3."""

    batch_id: int
    total: int
    auto_classified: int
    review_required: int
    unclassified: int


class BatchTransaction(BaseModel):
    """배치 거래 응답."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    company_id: int
    transaction_date: date
    description: str | None = None
    debit: Decimal
    credit: Decimal
    balance: Decimal | None = None
    ai_account_code: str | None = None
    ai_account_name: str | None = None
    ai_confidence: Decimal | None = None
    ai_note: str | None = None
    confirmed_account_code: str | None = None
    is_confirmed: bool
    journal_entry_id: int | None = None
    import_batch_id: int | None = None


class ClassifyResult(BaseModel):
    batch_id: int
    classified: int


class ConfirmRequest(BaseModel):
    account_code: str = Field(min_length=1, max_length=10)


class ApplyResult(BaseModel):
    batch_id: int
    applied: int
    journal_entry_ids: list[int]
