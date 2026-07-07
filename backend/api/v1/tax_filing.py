"""세무 캘린더 / 신고 일정 엔드포인트 (DEV_SPEC §8-4)."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from agents.brainos.tax_agent import TaxAgent
from api.deps import get_current_user, get_db, require_roles, scoped_company_ids
from core.tax.schedule_template import alert_level
from models import Company, TaxSchedule, User
from schemas.tax_schedule import (
    AlertItem,
    FileResult,
    GenerateRequest,
    GenerateResult,
    TaxScheduleRead,
)
from scheduler.jobs.tax_deadline_alert import generate_yearly_schedules

router = APIRouter()


async def _get_or_404(db: AsyncSession, schedule_id: int) -> TaxSchedule:
    s = await db.get(TaxSchedule, schedule_id)
    if s is None:
        raise HTTPException(status_code=404, detail="세무 일정을 찾을 수 없습니다.")
    return s


@router.get("", response_model=list[TaxScheduleRead])
async def list_schedules(
    company_id: int | None = None,
    year: int | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[TaxSchedule]:
    stmt = select(TaxSchedule).order_by(TaxSchedule.due_date)
    ids = await scoped_company_ids(user, db, company_id)
    if ids is not None:
        if not ids:
            return []
        stmt = stmt.where(TaxSchedule.company_id.in_(ids))
    if year is not None:
        stmt = stmt.where(TaxSchedule.tax_year == year)
    return list((await db.execute(stmt)).scalars().all())


@router.get("/upcoming", response_model=list[TaxScheduleRead])
async def upcoming_schedules(
    company_id: int | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[TaxSchedule]:
    """D-30 이내 PENDING 일정."""
    today = date.today()
    stmt = select(TaxSchedule).where(
        TaxSchedule.status == "PENDING", TaxSchedule.due_date >= today
    )
    ids = await scoped_company_ids(user, db, company_id)
    if ids is not None:
        if not ids:
            return []
        stmt = stmt.where(TaxSchedule.company_id.in_(ids))
    rows = (await db.execute(stmt.order_by(TaxSchedule.due_date))).scalars().all()
    return [s for s in rows if (s.due_date - today).days <= 30]


@router.get("/alerts", response_model=list[AlertItem])
async def alert_schedules(
    company_id: int | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[AlertItem]:
    """D-7 이내 PENDING 일정 + 알림 레벨."""
    today = date.today()
    stmt = select(TaxSchedule).where(TaxSchedule.status == "PENDING")
    ids = await scoped_company_ids(user, db, company_id)
    if ids is not None:
        if not ids:
            return []
        stmt = stmt.where(TaxSchedule.company_id.in_(ids))
    rows = (await db.execute(stmt.order_by(TaxSchedule.due_date))).scalars().all()

    out: list[AlertItem] = []
    for s in rows:
        days = (s.due_date - today).days
        level = alert_level(days)
        if level is None:
            continue
        out.append(
            AlertItem(
                id=s.id,
                company_id=s.company_id,
                schedule_type=s.schedule_type,
                due_date=s.due_date,
                days_left=days,
                alert_level=level,
                notes=s.notes,
            )
        )
    return out


@router.post("/generate", response_model=GenerateResult)
async def generate_schedules(
    payload: GenerateRequest,
    _admin: User = Depends(require_roles("ADMIN")),
) -> GenerateResult:
    """연간 세무신고 일정 생성(멱등)."""
    result = await generate_yearly_schedules(payload.year)
    return GenerateResult(**result)


@router.post("/{schedule_id}/file", response_model=FileResult)
async def file_schedule(
    schedule_id: int,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_roles("ADMIN")),
) -> FileResult:
    """신고 완료 처리."""
    s = await _get_or_404(db, schedule_id)
    s.status = "FILED"
    s.filed_date = date.today()
    await db.commit()
    await db.refresh(s)
    return FileResult(id=s.id, status=s.status, filed_date=s.filed_date)


@router.post("/{schedule_id}/dispatch")
async def dispatch_schedule(
    schedule_id: int,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_roles("ADMIN")),
) -> dict:
    """Brain OS 세무신고 파견 (미설정 시 graceful)."""
    s = await _get_or_404(db, schedule_id)
    company = await db.get(Company, s.company_id) if s.company_id else None
    result = await TaxAgent().dispatch_filing(
        schedule={"type": s.schedule_type, "due_date": str(s.due_date), "year": s.tax_year},
        company_data={"id": s.company_id, "name": company.name if company else None},
    )
    return {"schedule_id": schedule_id, **result}
