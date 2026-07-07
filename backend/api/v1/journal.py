"""전표·장부(F6) 엔드포인트 — 계정과목 / 전표 CRUD / 총계정원장 / 합계잔액시산표.

모든 엔드포인트는 업체 권한 스코프(assert_company_access). 집계(원장/시산표)는
재무제표(report_service)와 동일하게 전 전표 라인 기준(상태 무관)으로 계산한다.
"""

import re
from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import (
    assert_company_access,
    assert_period_open,
    get_current_user,
    get_db,
    require_roles,
    scoped_company_ids,
)
from models import ChartOfAccount, Company, JournalEntry, JournalEntryLine, User
from schemas.journal import (
    AccountCreate,
    AccountRead,
    JournalEntryCreate,
    JournalEntryRead,
    JournalLineRead,
    LedgerRow,
    TrialBalanceRow,
)

router = APIRouter()


# ---------- 헬퍼 ----------

async def _next_entry_no(db: AsyncSession, company: Company) -> str:
    """업체코드-연번(예: C001-00001)."""
    pat = re.compile(rf"^{re.escape(company.code)}-(\d+)$")
    rows = await db.execute(
        select(JournalEntry.entry_no).where(JournalEntry.company_id == company.id)
    )
    mx = 0
    for (eno,) in rows.all():
        m = pat.match(eno or "")
        if m:
            mx = max(mx, int(m.group(1)))
    return f"{company.code}-{mx + 1:05d}"


async def _lines_of(db: AsyncSession, entry_id: int) -> list[JournalEntryLine]:
    rows = await db.execute(
        select(JournalEntryLine)
        .where(JournalEntryLine.entry_id == entry_id)
        .order_by(JournalEntryLine.line_no)
    )
    return list(rows.scalars().all())


def _entry_read(entry: JournalEntry, lines: list[JournalEntryLine]) -> JournalEntryRead:
    return JournalEntryRead(
        id=entry.id,
        company_id=entry.company_id,
        entry_no=entry.entry_no,
        entry_date=entry.entry_date,
        description=entry.description,
        entry_type=entry.entry_type,
        source_type=entry.source_type,
        status=entry.status,
        created_at=entry.created_at,
        lines=[JournalLineRead.model_validate(line) for line in lines],
    )


def _validate_balance(lines) -> None:
    debit = sum((Decimal(str(line.debit or 0)) for line in lines), Decimal(0))
    credit = sum((Decimal(str(line.credit or 0)) for line in lines), Decimal(0))
    if debit != credit:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"차변 합계({debit:,})와 대변 합계({credit:,})가 일치하지 않습니다.",
        )
    if debit == 0:
        raise HTTPException(status_code=400, detail="금액을 입력하세요.")


# ---------- 계정과목 ----------

@router.get("/accounts", response_model=list[AccountRead])
async def list_accounts(
    company_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[ChartOfAccount]:
    """공통(company_id NULL) + 해당 업체 계정과목."""
    await assert_company_access(user, company_id, db)
    stmt = (
        select(ChartOfAccount)
        .where(
            ChartOfAccount.is_active.is_(True),
            (ChartOfAccount.company_id.is_(None)) | (ChartOfAccount.company_id == company_id),
        )
        .order_by(ChartOfAccount.account_code)
    )
    return list((await db.execute(stmt)).scalars().all())


@router.post("/accounts", response_model=AccountRead, status_code=status.HTTP_201_CREATED)
async def create_account(
    payload: AccountCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> ChartOfAccount:
    """업체 사용자 정의 계정과목 추가."""
    await assert_company_access(user, payload.company_id, db)
    dup = await db.execute(
        select(ChartOfAccount).where(
            ChartOfAccount.account_code == payload.account_code,
            (ChartOfAccount.company_id.is_(None)) | (ChartOfAccount.company_id == payload.company_id),
        )
    )
    if dup.scalar_one_or_none() is not None:
        raise HTTPException(status_code=409, detail="이미 존재하는 계정코드입니다.")
    acc = ChartOfAccount(**payload.model_dump(), is_system=False, is_active=True)
    db.add(acc)
    await db.commit()
    await db.refresh(acc)
    return acc


# ---------- 전표 CRUD ----------

@router.get("/entries", response_model=list[JournalEntryRead])
async def list_entries(
    company_id: int | None = None,
    start: date | None = None,
    end: date | None = None,
    status_filter: str | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[JournalEntryRead]:
    """전표 목록(권한 업체로 제한, 라인 제외). 최근순."""
    stmt = select(JournalEntry).order_by(
        JournalEntry.entry_date.desc(), JournalEntry.id.desc()
    )
    ids = await scoped_company_ids(user, db, company_id)
    if ids is not None:
        if not ids:
            return []
        stmt = stmt.where(JournalEntry.company_id.in_(ids))
    if start is not None:
        stmt = stmt.where(JournalEntry.entry_date >= start)
    if end is not None:
        stmt = stmt.where(JournalEntry.entry_date <= end)
    if status_filter:
        stmt = stmt.where(JournalEntry.status == status_filter)
    entries = list((await db.execute(stmt)).scalars().all())
    return [_entry_read(e, []) for e in entries]


@router.get("/entries/{entry_id}", response_model=JournalEntryRead)
async def get_entry(
    entry_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> JournalEntryRead:
    entry = await db.get(JournalEntry, entry_id)
    if entry is None:
        raise HTTPException(status_code=404, detail="전표를 찾을 수 없습니다.")
    await assert_company_access(user, entry.company_id, db)
    return _entry_read(entry, await _lines_of(db, entry_id))


@router.post("/entries", response_model=JournalEntryRead, status_code=status.HTTP_201_CREATED)
async def create_entry(
    payload: JournalEntryCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> JournalEntryRead:
    """전표 직접입력(복식부기). 차변=대변 검증."""
    company = await assert_company_access(user, payload.company_id, db)
    await assert_period_open(db, company.id, payload.entry_date.year, payload.entry_date.month)
    _validate_balance(payload.lines)

    entry = JournalEntry(
        company_id=company.id,
        entry_no=await _next_entry_no(db, company),
        entry_date=payload.entry_date,
        description=payload.description,
        entry_type=payload.entry_type,
        source_type="MANUAL",
        status="DRAFT",
        created_by=user.id,
    )
    db.add(entry)
    await db.flush()
    for i, line in enumerate(payload.lines, start=1):
        db.add(
            JournalEntryLine(
                entry_id=entry.id,
                line_no=i,
                account_code=line.account_code,
                account_name=line.account_name,
                debit=line.debit,
                credit=line.credit,
                description=line.description,
            )
        )
    await db.commit()
    await db.refresh(entry)
    return _entry_read(entry, await _lines_of(db, entry.id))


@router.put("/entries/{entry_id}", response_model=JournalEntryRead)
async def update_entry(
    entry_id: int,
    payload: JournalEntryCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> JournalEntryRead:
    """전표 수정(DRAFT만). 라인 전체 교체 + 차대 검증."""
    entry = await db.get(JournalEntry, entry_id)
    if entry is None:
        raise HTTPException(status_code=404, detail="전표를 찾을 수 없습니다.")
    await assert_company_access(user, entry.company_id, db)
    await assert_period_open(db, entry.company_id, entry.entry_date.year, entry.entry_date.month)
    if (payload.entry_date.year, payload.entry_date.month) != (entry.entry_date.year, entry.entry_date.month):
        await assert_period_open(db, entry.company_id, payload.entry_date.year, payload.entry_date.month)
    if entry.status != "DRAFT":
        raise HTTPException(status_code=400, detail="전기된 전표는 수정할 수 없습니다.")
    _validate_balance(payload.lines)

    for line in await _lines_of(db, entry_id):
        await db.delete(line)
    entry.entry_date = payload.entry_date
    entry.description = payload.description
    entry.entry_type = payload.entry_type
    await db.flush()
    for i, line in enumerate(payload.lines, start=1):
        db.add(
            JournalEntryLine(
                entry_id=entry.id,
                line_no=i,
                account_code=line.account_code,
                account_name=line.account_name,
                debit=line.debit,
                credit=line.credit,
                description=line.description,
            )
        )
    await db.commit()
    await db.refresh(entry)
    return _entry_read(entry, await _lines_of(db, entry.id))


@router.post("/entries/{entry_id}/post", response_model=JournalEntryRead)
async def post_entry(
    entry_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> JournalEntryRead:
    """전표 전기(DRAFT → POSTED)."""
    entry = await db.get(JournalEntry, entry_id)
    if entry is None:
        raise HTTPException(status_code=404, detail="전표를 찾을 수 없습니다.")
    await assert_company_access(user, entry.company_id, db)
    await assert_period_open(db, entry.company_id, entry.entry_date.year, entry.entry_date.month)
    entry.status = "POSTED"
    entry.approved_by = user.id
    await db.commit()
    await db.refresh(entry)
    return _entry_read(entry, await _lines_of(db, entry.id))


@router.delete("/entries/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_entry(
    entry_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    """전표 삭제(DRAFT만)."""
    entry = await db.get(JournalEntry, entry_id)
    if entry is None:
        raise HTTPException(status_code=404, detail="전표를 찾을 수 없습니다.")
    await assert_company_access(user, entry.company_id, db)
    await assert_period_open(db, entry.company_id, entry.entry_date.year, entry.entry_date.month)
    if entry.status != "DRAFT":
        raise HTTPException(status_code=400, detail="전기된 전표는 삭제할 수 없습니다.")
    for line in await _lines_of(db, entry_id):
        await db.delete(line)
    await db.delete(entry)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------- 장부 ----------

@router.get("/general-ledger", response_model=list[LedgerRow])
async def general_ledger(
    company_id: int,
    account_code: str,
    start: date | None = None,
    end: date | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[LedgerRow]:
    """총계정원장: 계정별 차/대/누적잔액(차변−대변)."""
    await assert_company_access(user, company_id, db)
    stmt = (
        select(
            JournalEntry.id,
            JournalEntry.entry_no,
            JournalEntry.entry_date,
            JournalEntry.description,
            JournalEntryLine.debit,
            JournalEntryLine.credit,
        )
        .join(JournalEntry, JournalEntry.id == JournalEntryLine.entry_id)
        .where(
            JournalEntry.company_id == company_id,
            JournalEntryLine.account_code == account_code,
        )
        .order_by(JournalEntry.entry_date, JournalEntry.id)
    )
    if start is not None:
        stmt = stmt.where(JournalEntry.entry_date >= start)
    if end is not None:
        stmt = stmt.where(JournalEntry.entry_date <= end)

    bal = Decimal(0)
    out: list[LedgerRow] = []
    for r in (await db.execute(stmt)).all():
        d = Decimal(str(r.debit or 0))
        c = Decimal(str(r.credit or 0))
        bal += d - c
        out.append(
            LedgerRow(
                entry_id=r.id,
                entry_no=r.entry_no,
                entry_date=r.entry_date,
                description=r.description,
                debit=d,
                credit=c,
                balance=bal,
            )
        )
    return out


@router.get("/trial-balance", response_model=list[TrialBalanceRow])
async def trial_balance(
    company_id: int,
    as_of: date | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[TrialBalanceRow]:
    """합계잔액시산표: 계정별 차변합/대변합/잔액."""
    await assert_company_access(user, company_id, db)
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
        .where(JournalEntry.company_id == company_id)
        .group_by(JournalEntryLine.account_code, ChartOfAccount.account_type)
        .order_by(JournalEntryLine.account_code)
    )
    if as_of is not None:
        stmt = stmt.where(JournalEntry.entry_date <= as_of)

    out: list[TrialBalanceRow] = []
    for r in (await db.execute(stmt)).all():
        d = Decimal(str(r.debit or 0))
        c = Decimal(str(r.credit or 0))
        out.append(
            TrialBalanceRow(
                account_code=r.account_code,
                account_name=r.account_name or r.account_code,
                account_type=r.account_type,
                debit=d,
                credit=c,
                balance=d - c,
            )
        )
    return out
