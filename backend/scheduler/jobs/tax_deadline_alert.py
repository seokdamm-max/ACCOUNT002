"""세무 일정 생성 + 마감 알림 잡."""

from datetime import date

from sqlalchemy import select

from core.tax.schedule_template import alert_level, build_schedule_rows
from database.connection import async_session_maker
from models import Company, TaxSchedule
from services.notification_service import send_deadline_alert


async def generate_yearly_schedules(year: int) -> dict:
    """연간 세무신고 일정을 생성한다(멱등)."""
    async with async_session_maker() as db:
        companies = list(
            (
                await db.execute(
                    select(Company.id, Company.biz_type, Company.vat_type).where(
                        Company.is_active.is_(True)
                    )
                )
            ).all()
        )
        rows = build_schedule_rows(
            year,
            [{"id": cid, "biz_type": bt, "vat_type": vt} for cid, bt, vt in companies],
        )

        # 기존 (company_id, schedule_type, tax_year, due_date) 집합
        existing = set(
            (
                await db.execute(
                    select(
                        TaxSchedule.company_id,
                        TaxSchedule.schedule_type,
                        TaxSchedule.tax_year,
                        TaxSchedule.due_date,
                    ).where(TaxSchedule.tax_year == year)
                )
            ).all()
        )

        inserted = 0
        for r in rows:
            key = (r["company_id"], r["schedule_type"], r["tax_year"], r["due_date"])
            if key in existing:
                continue
            db.add(TaxSchedule(**r))
            inserted += 1
        await db.commit()
    return {"year": year, "inserted": inserted, "total_template": len(rows)}


async def send_due_alerts(today: date | None = None) -> dict:
    """오늘 기준 D-7/D-3/D-1 PENDING 일정에 알림 발송."""
    today = today or date.today()
    sent = 0
    async with async_session_maker() as db:
        rows = (
            await db.execute(
                select(TaxSchedule).where(TaxSchedule.status == "PENDING")
            )
        ).scalars().all()
        for s in rows:
            level = alert_level((s.due_date - today).days)
            if level is None:
                continue
            send_deadline_alert(
                subject=f"[세무마감 {level}] {s.notes or s.schedule_type} ({s.due_date})",
                body=f"사업체 {s.company_id} · {s.schedule_type} · 마감일 {s.due_date}",
            )
            sent += 1
    return {"date": str(today), "alerts_sent": sent}
