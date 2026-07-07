"""재무제표 서비스: 전표 집계 → 손익/재무상태/합산."""

import calendar
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from core.reporting.balance_sheet import build_balance_sheet
from core.reporting.cash_flow import CASH_CODES, build_cash_flow
from core.reporting.income_statement import build_income_statement
from models import ChartOfAccount, Company, JournalEntry, JournalEntryLine


async def _aggregate(
    db: AsyncSession, company_id: int, start: date, end: date
) -> list[dict]:
    """기간 내 전표 라인을 계정별로 집계(차/대 합계 + 계정유형)."""
    stmt = (
        select(
            JournalEntryLine.account_code,
            func.max(JournalEntryLine.account_name).label("account_name"),
            ChartOfAccount.account_type,
            func.sum(JournalEntryLine.debit).label("debit"),
            func.sum(JournalEntryLine.credit).label("credit"),
        )
        .join(JournalEntry, JournalEntry.id == JournalEntryLine.entry_id)
        .join(
            ChartOfAccount,
            (ChartOfAccount.account_code == JournalEntryLine.account_code)
            & (ChartOfAccount.company_id.is_(None)),
            isouter=True,
        )
        .where(
            JournalEntry.company_id == company_id,
            JournalEntry.entry_date >= start,
            JournalEntry.entry_date <= end,
        )
        .group_by(JournalEntryLine.account_code, ChartOfAccount.account_type)
    )
    result = await db.execute(stmt)
    return [
        {
            "account_code": r.account_code,
            "account_name": r.account_name,
            "account_type": r.account_type,
            "debit": float(r.debit or 0),
            "credit": float(r.credit or 0),
        }
        for r in result
    ]


def _period(year: int, month: int | None) -> tuple[date, date]:
    if month:
        last = calendar.monthrange(year, month)[1]
        return date(year, month, 1), date(year, month, last)
    return date(year, 1, 1), date(year, 12, 31)


async def income_statement(
    db: AsyncSession, company_id: int, year: int, month: int | None = None
) -> dict:
    start, end = _period(year, month)
    rows = await _aggregate(db, company_id, start, end)
    return {
        "company_id": company_id,
        "year": year,
        "month": month,
        **build_income_statement(rows),
    }


async def balance_sheet(db: AsyncSession, company_id: int, as_of: date) -> dict:
    # 누적: 연초(또는 그 이전 전체) ~ as_of. 단순화: 전체 기간 누적.
    rows = await _aggregate(db, company_id, date(2000, 1, 1), as_of)
    # 당기순이익 = 당해연도 P&L (연초~as_of)
    pl_rows = await _aggregate(db, company_id, date(as_of.year, 1, 1), as_of)
    net_income = build_income_statement(pl_rows)["net_income"]
    return {
        "company_id": company_id,
        "as_of": str(as_of),
        **build_balance_sheet(rows, net_income),
    }


async def _cash_counterparts(
    db: AsyncSession, company_id: int, start: date, end: date
) -> list[dict]:
    """기간 내 '현금 전표'의 비현금 상대계정을 계정별 집계."""
    cash_entries = (
        select(JournalEntryLine.entry_id)
        .join(JournalEntry, JournalEntry.id == JournalEntryLine.entry_id)
        .where(
            JournalEntry.company_id == company_id,
            JournalEntry.entry_date >= start,
            JournalEntry.entry_date <= end,
            JournalEntryLine.account_code.in_(CASH_CODES),
        )
        .distinct()
    )
    stmt = (
        select(
            JournalEntryLine.account_code,
            func.max(JournalEntryLine.account_name).label("account_name"),
            ChartOfAccount.account_type,
            func.sum(JournalEntryLine.debit).label("debit"),
            func.sum(JournalEntryLine.credit).label("credit"),
        )
        .join(
            ChartOfAccount,
            (ChartOfAccount.account_code == JournalEntryLine.account_code)
            & (ChartOfAccount.company_id.is_(None)),
            isouter=True,
        )
        .where(
            JournalEntryLine.entry_id.in_(cash_entries),
            JournalEntryLine.account_code.notin_(CASH_CODES),
        )
        .group_by(JournalEntryLine.account_code, ChartOfAccount.account_type)
    )
    result = await db.execute(stmt)
    return [
        {
            "account_code": r.account_code,
            "account_name": r.account_name,
            "account_type": r.account_type,
            "debit": float(r.debit or 0),
            "credit": float(r.credit or 0),
        }
        for r in result
    ]


async def _cash_balance_before(db: AsyncSession, company_id: int, start: date) -> float:
    """기초 현금(현금성 계정의 start 이전 누적 차변−대변)."""
    stmt = (
        select(
            func.coalesce(func.sum(JournalEntryLine.debit), 0),
            func.coalesce(func.sum(JournalEntryLine.credit), 0),
        )
        .join(JournalEntry, JournalEntry.id == JournalEntryLine.entry_id)
        .where(
            JournalEntry.company_id == company_id,
            JournalEntryLine.account_code.in_(CASH_CODES),
            JournalEntry.entry_date < start,
        )
    )
    d, c = (await db.execute(stmt)).one()
    return float(d or 0) - float(c or 0)


async def cash_flow(
    db: AsyncSession, company_id: int, year: int, month: int | None = None
) -> dict:
    start, end = _period(year, month)
    counterparts = await _cash_counterparts(db, company_id, start, end)
    beginning = await _cash_balance_before(db, company_id, start)
    return {
        "company_id": company_id,
        "year": year,
        "month": month,
        **build_cash_flow(counterparts, beginning),
    }


async def consolidated(
    db: AsyncSession,
    year: int,
    month: int | None = None,
    company_ids: list[int] | None = None,
) -> dict:
    stmt = select(Company.id).where(Company.is_active.is_(True))
    if company_ids is not None:
        stmt = stmt.where(Company.id.in_(company_ids))
    companies = list((await db.execute(stmt)).scalars())
    revenue = expense = net = 0.0
    per_company = []
    for cid in companies:
        s = await income_statement(db, cid, year, month)
        revenue += s["revenue_total"]
        expense += s["expense_total"]
        net += s["net_income"]
        per_company.append(
            {"company_id": cid, "net_income": s["net_income"]}
        )
    return {
        "year": year,
        "month": month,
        "company_count": len(companies),
        "revenue_total": revenue,
        "expense_total": expense,
        "net_income": net,
        "per_company": per_company,
    }
