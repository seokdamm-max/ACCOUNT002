"""잔액대사 — 장부(전표) 잔액을 통장·자금일보 실제 잔액과 대조."""

from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import assert_company_access, get_current_user, get_db
from models import (
    BankTransaction,
    FundTransaction,
    JournalEntry,
    JournalEntryLine,
    User,
)
from schemas.reconciliation import (
    ReconAccount,
    ReconciliationResult,
    ReconPendingItem,
)

router = APIRouter()

BANK_CODE = "0103"  # 보통예금
CASH_CODE = "0101"  # 현금


async def _ledger_balance(
    db: AsyncSession, company_id: int, account_code: str, as_of: date
) -> Decimal:
    """전표 기준 계정 잔액(차변합−대변합, entry_date <= as_of)."""
    stmt = (
        select(
            func.coalesce(func.sum(JournalEntryLine.debit), 0),
            func.coalesce(func.sum(JournalEntryLine.credit), 0),
        )
        .join(JournalEntry, JournalEntry.id == JournalEntryLine.entry_id)
        .where(
            JournalEntry.company_id == company_id,
            JournalEntryLine.account_code == account_code,
            JournalEntry.entry_date <= as_of,
        )
    )
    d, c = (await db.execute(stmt)).one()
    return Decimal(d or 0) - Decimal(c or 0)


@router.get("", response_model=ReconciliationResult)
async def reconcile(
    company_id: int,
    as_of: date | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ReconciliationResult:
    """기준일 현재 장부 잔액 vs 통장/자금일보 잔액 대조."""
    company = await assert_company_access(user, company_id, db)
    as_of = as_of or date.today()

    # ---------- 보통예금(0103) vs 통장 ----------
    ledger_bank = await _ledger_balance(db, company_id, BANK_CODE, as_of)
    bank_stmt_balance = (
        await db.execute(
            select(BankTransaction.balance)
            .where(
                BankTransaction.company_id == company_id,
                BankTransaction.transaction_date <= as_of,
            )
            .order_by(
                BankTransaction.transaction_date.desc(), BankTransaction.id.desc()
            )
            .limit(1)
        )
    ).scalar_one_or_none()
    bank_actual = Decimal(bank_stmt_balance) if bank_stmt_balance is not None else Decimal(0)

    pending_rows = (
        await db.execute(
            select(BankTransaction)
            .where(
                BankTransaction.company_id == company_id,
                BankTransaction.journal_entry_id.is_(None),
                BankTransaction.transaction_date <= as_of,
            )
            .order_by(BankTransaction.transaction_date, BankTransaction.id)
        )
    ).scalars().all()
    pending_items = [
        ReconPendingItem(
            transaction_date=r.transaction_date,
            description=r.description,
            debit=Decimal(r.debit or 0),
            credit=Decimal(r.credit or 0),
        )
        for r in pending_rows
    ]
    pending_net = sum(
        (Decimal(r.credit or 0) - Decimal(r.debit or 0) for r in pending_rows),
        Decimal(0),
    )
    bank_diff = bank_actual - ledger_bank
    bank = ReconAccount(
        account_code=BANK_CODE,
        account_name="보통예금",
        ledger_balance=ledger_bank,
        actual_balance=bank_actual,
        actual_label="통장 잔액",
        difference=bank_diff,
        reconciled=abs(bank_diff) < 1,
        pending_count=len(pending_rows),
        pending_net=pending_net,
    )

    # ---------- 현금(0101) vs 자금일보(KRW) ----------
    ledger_cash = await _ledger_balance(db, company_id, CASH_CODE, as_of)

    def _fund_sum(direction: str) -> Decimal:
        return select(func.coalesce(func.sum(FundTransaction.amount), 0)).where(
            FundTransaction.company_id == company_id,
            FundTransaction.currency == "KRW",
            FundTransaction.direction == direction,
            FundTransaction.txn_date <= as_of,
        )

    fund_in = (await db.execute(_fund_sum("IN"))).scalar_one()
    fund_out = (await db.execute(_fund_sum("OUT"))).scalar_one()
    fund_actual = Decimal(fund_in or 0) - Decimal(fund_out or 0)
    cash_diff = fund_actual - ledger_cash
    cash = ReconAccount(
        account_code=CASH_CODE,
        account_name="현금",
        ledger_balance=ledger_cash,
        actual_balance=fund_actual,
        actual_label="자금일보(KRW)",
        difference=cash_diff,
        reconciled=abs(cash_diff) < 1,
        pending_count=0,
        pending_net=Decimal(0),
    )

    return ReconciliationResult(
        company_id=company_id,
        company_name=company.name,
        as_of=as_of,
        bank=bank,
        cash=cash,
        pending_items=pending_items,
    )
