"""APScheduler 설정 (lifespan 에서 기동, ENABLE_SCHEDULER 시)."""

import logging

from config import settings
from scheduler.jobs.tax_deadline_alert import (
    generate_yearly_schedules,
    send_due_alerts,
)

logger = logging.getLogger("accagent.scheduler")
_scheduler = None


def start_scheduler() -> None:
    """AsyncIOScheduler 기동 + 잡 등록."""
    global _scheduler
    if _scheduler is not None:
        return
    from apscheduler.schedulers.asyncio import AsyncIOScheduler

    _scheduler = AsyncIOScheduler(timezone="Asia/Seoul")

    # 매일 09:00 마감 알림
    _scheduler.add_job(send_due_alerts, "cron", hour=9, minute=0, id="deadline_alert")
    # 매년 1월 1일 00:10 당해 연도 일정 생성
    async def _gen_current_year():
        from datetime import date

        await generate_yearly_schedules(date.today().year)

    _scheduler.add_job(
        _gen_current_year, "cron", month=1, day=1, hour=0, minute=10, id="yearly_gen"
    )

    _scheduler.start()
    logger.info("APScheduler started (deadline_alert 09:00, yearly_gen 01-01)")


def shutdown_scheduler() -> None:
    global _scheduler
    if _scheduler is not None:
        _scheduler.shutdown(wait=False)
        _scheduler = None
        logger.info("APScheduler stopped")
