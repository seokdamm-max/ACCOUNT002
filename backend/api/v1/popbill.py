"""팝빌 홈택스 전자세금계산서 수집 엔드포인트."""

import asyncio

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import assert_company_access, get_current_user, get_db, require_roles
from models import TaxInvoice, User
from services import popbill_service

router = APIRouter()


def _require_configured():
    if not popbill_service.configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="팝빌이 설정되지 않았습니다. 관리자가 POPBILL_LINK_ID·POPBILL_SECRET_KEY를 설정하세요.",
        )


class CollectRequest(BaseModel):
    company_id: int
    sell_buy: str = Field(pattern="^(SELL|BUY)$")  # 매출|매입
    date_type: str = Field(default="W", pattern="^(W|I|T)$")  # 작성|발행|거래일자
    start: str  # yyyy-mm-dd
    end: str


class ImportRequest(BaseModel):
    company_id: int
    job_id: str
    sell_buy: str = Field(pattern="^(SELL|BUY)$")


def _ymd(s: str) -> str:
    return "".join(ch for ch in (s or "") if ch.isdigit())[:8]


@router.get("/status")
async def popbill_status(user: User = Depends(get_current_user)) -> dict:
    """팝빌 연동 설정 여부."""
    return {"configured": popbill_service.configured()}


@router.post("/hometax/request")
async def request_collection(
    payload: CollectRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> dict:
    """홈택스 세금계산서 수집 작업 요청 → job_id."""
    _require_configured()
    company = await assert_company_access(user, payload.company_id, db)
    try:
        job_id = await asyncio.to_thread(
            popbill_service.request_job,
            company.biz_reg_no, payload.sell_buy, payload.date_type,
            _ymd(payload.start), _ymd(payload.end),
        )
    except Exception as exc:  # noqa: BLE001 (popbill.PopbillException 등)
        raise HTTPException(status_code=400, detail=f"팝빌 수집요청 실패: {exc}")
    return {"job_id": job_id}


@router.get("/hometax/state")
async def collection_state(
    company_id: int,
    job_id: str,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """수집 작업 상태(1=대기,2=진행,3=완료)."""
    _require_configured()
    company = await assert_company_access(user, company_id, db)
    try:
        return await asyncio.to_thread(popbill_service.get_job_state, company.biz_reg_no, job_id)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=f"팝빌 상태조회 실패: {exc}")


@router.post("/hometax/import")
async def import_collected(
    payload: ImportRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> dict:
    """수집 완료된 작업의 세금계산서를 우리 시스템으로 가져온다(중복 제외)."""
    _require_configured()
    company = await assert_company_access(user, payload.company_id, db)
    try:
        items = await asyncio.to_thread(
            popbill_service.search_collected, company.biz_reg_no, payload.job_id
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=f"팝빌 결과조회 실패: {exc}")

    # 기존 승인번호(중복 방지)
    existing = {
        n for (n,) in (
            await db.execute(
                select(TaxInvoice.invoice_no).where(
                    TaxInvoice.company_id == payload.company_id,
                    TaxInvoice.invoice_no.is_not(None),
                )
            )
        ).all()
    }

    imported = skipped = 0
    seen: set[str] = set()
    for item in items:
        m = popbill_service.map_item(item, payload.sell_buy)
        no = m.get("invoice_no")
        if m["issue_date"] is None or m["total_amount"] <= 0:
            skipped += 1
            continue
        if no and (no in existing or no in seen):
            skipped += 1
            continue
        if no:
            seen.add(no)
        db.add(
            TaxInvoice(
                company_id=payload.company_id,
                invoice_no=m["invoice_no"],
                invoice_type=m["invoice_type"],
                trade_type=m["trade_type"],
                issue_date=m["issue_date"],
                supply_amount=m["supply_amount"],
                tax_amount=m["tax_amount"],
                total_amount=m["total_amount"],
                counterpart_biz_no=m["counterpart_biz_no"],
                counterpart_name=m["counterpart_name"],
                status="ISSUED",
            )
        )
        imported += 1

    await db.commit()
    return {"total": len(items), "imported": imported, "skipped": skipped}
