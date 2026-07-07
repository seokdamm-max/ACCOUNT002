"""잔액대사 Pydantic 스키마."""

from datetime import date
from decimal import Decimal

from pydantic import BaseModel


class ReconPendingItem(BaseModel):
    """장부 미반영(미전기) 통장 거래."""

    transaction_date: date
    description: str | None = None
    debit: Decimal  # 출금
    credit: Decimal  # 입금


class ReconAccount(BaseModel):
    """한 계정의 장부 vs 실제 대사."""

    account_code: str
    account_name: str
    ledger_balance: Decimal  # 장부 잔액(전표 기준)
    actual_balance: Decimal  # 실제 잔액(통장/자금일보)
    actual_label: str  # 실제 잔액 출처 라벨
    difference: Decimal  # 실제 − 장부
    reconciled: bool  # 차이 < 1
    pending_count: int  # 미반영 통장거래 건수
    pending_net: Decimal  # 미반영 순액(입금−출금)


class ReconciliationResult(BaseModel):
    """잔액대사 결과(은행·현금)."""

    company_id: int
    company_name: str
    as_of: date
    bank: ReconAccount  # 보통예금(0103) vs 통장
    cash: ReconAccount  # 현금(0101) vs 자금일보(KRW)
    pending_items: list[ReconPendingItem]
