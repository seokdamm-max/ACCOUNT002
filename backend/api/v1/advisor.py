"""AI 진단(어드바이저) 엔드포인트."""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import assert_company_access, get_current_user, get_db
from models import User
from schemas.advisor import AdvisorResult
from services import advisor_service

router = APIRouter()


@router.get("", response_model=AdvisorResult)
async def diagnose(
    company_id: int,
    year: int,
    month: int | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """재무·세무 데이터를 분석해 요약·이상징후·권고를 반환."""
    await assert_company_access(user, company_id, db)
    return await advisor_service.diagnose(db, company_id, year, month)
