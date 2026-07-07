"""월마감/전기 잠금 엔드포인트."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import (
    assert_company_access,
    get_current_user,
    get_db,
    require_roles,
)
from models import PeriodClose, User
from schemas.period_close import PeriodCloseRead, PeriodCloseRequest

router = APIRouter()


async def _get(db: AsyncSession, company_id: int, year: int, month: int) -> PeriodClose | None:
    return (
        await db.execute(
            select(PeriodClose).where(
                PeriodClose.company_id == company_id,
                PeriodClose.year == year,
                PeriodClose.month == month,
            )
        )
    ).scalar_one_or_none()


@router.get("", response_model=list[PeriodCloseRead])
async def list_period_close(
    company_id: int,
    year: int | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[PeriodClose]:
    """업체의 마감 상태 목록(연도 필터 가능)."""
    await assert_company_access(user, company_id, db)
    stmt = select(PeriodClose).where(PeriodClose.company_id == company_id)
    if year is not None:
        stmt = stmt.where(PeriodClose.year == year)
    stmt = stmt.order_by(PeriodClose.year, PeriodClose.month)
    return list((await db.execute(stmt)).scalars().all())


@router.post("", response_model=PeriodCloseRead, status_code=status.HTTP_201_CREATED)
async def close_period(
    payload: PeriodCloseRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> PeriodClose:
    """해당 연월을 마감(전기 잠금). 기존 기록이 있으면 마감 상태로 갱신."""
    await assert_company_access(user, payload.company_id, db)
    row = await _get(db, payload.company_id, payload.year, payload.month)
    if row is None:
        row = PeriodClose(
            company_id=payload.company_id,
            year=payload.year,
            month=payload.month,
            is_closed=True,
            closed_by=user.id,
            memo=payload.memo,
        )
        db.add(row)
    else:
        row.is_closed = True
        row.closed_by = user.id
        row.memo = payload.memo
    await db.commit()
    await db.refresh(row)
    return row


@router.post("/reopen", response_model=PeriodCloseRead)
async def reopen_period(
    payload: PeriodCloseRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN")),
) -> PeriodClose:
    """마감 해제(재오픈). 주관리자(ADMIN)만 가능."""
    await assert_company_access(user, payload.company_id, db)
    row = await _get(db, payload.company_id, payload.year, payload.month)
    if row is None:
        raise HTTPException(status_code=404, detail="마감 내역이 없습니다.")
    row.is_closed = False
    row.closed_by = user.id
    await db.commit()
    await db.refresh(row)
    return row
