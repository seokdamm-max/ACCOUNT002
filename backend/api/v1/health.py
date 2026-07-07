"""헬스체크 엔드포인트 (DB 연결 확인 포함)."""

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_db

router = APIRouter()


@router.get("/health")
async def health_check(db: AsyncSession = Depends(get_db)) -> dict:
    """앱 라이브니스 + DB 연결 상태를 반환한다."""
    try:
        await db.execute(text("SELECT 1"))
        db_status = "connected"
    except Exception as exc:  # noqa: BLE001 - 연결 실패 사유를 그대로 노출
        db_status = f"error: {exc.__class__.__name__}"

    return {"status": "ok", "db": db_status}
