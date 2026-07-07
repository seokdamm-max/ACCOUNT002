"""월간 마감 자료 — 받아야 할 자료 체크리스트 + 엑셀/PDF 첨부 업로드/다운로드."""

import os
import uuid
from datetime import date

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import (
    assert_company_access,
    get_current_user,
    get_db,
    require_roles,
)
from config import settings
from models import (
    CardUsage,
    CloseAttachment,
    CloseChecklistItem,
    Employee,
    FundTransaction,
    PayrollRecord,
    SalesReceipt,
    ServicePayment,
    TaxInvoice,
    User,
)
from schemas.close_document import (
    AttachmentRead,
    ChecklistItemCreate,
    ChecklistItemRead,
    ChecklistItemUpdate,
)

router = APIRouter()

# 월마감 시 기본으로 받아야 할 자료 목록(시드). (doc_type, 제목)
DEFAULT_DOCS: list[tuple[str, str]] = [
    ("CARD_USAGE", "법인카드 사용내역"),
    ("TAX_SALES", "매출 세금계산서"),
    ("TAX_PURCHASE", "매입 세금계산서·계산서"),
    ("SALES_RECEIPT", "현금영수증·매출자료"),
    ("BANK", "통장(은행) 거래내역"),
    ("PAYROLL", "급여대장"),
    ("INSURANCE4", "4대보험 신고자료"),
    ("WITHHOLDING", "원천세(근로소득세) 신고자료"),
    ("ETC", "기타 자료"),
]

_ALLOWED_EXT = {".xlsx", ".xls", ".csv", ".pdf", ".png", ".jpg", ".jpeg", ".hwp", ".zip"}


def _company_dir(company_id: int, year: int, month: int) -> str:
    return os.path.join(settings.UPLOAD_DIR, "close", str(company_id), f"{year}{month:02d}")


def _to_read(item: CloseChecklistItem, atts: list[CloseAttachment]) -> ChecklistItemRead:
    return ChecklistItemRead(
        id=item.id,
        company_id=item.company_id,
        year=item.year,
        month=item.month,
        doc_type=item.doc_type,
        title=item.title,
        status=item.status,
        memo=item.memo,
        is_default=item.is_default,
        sort_order=item.sort_order,
        attachments=[AttachmentRead.model_validate(a) for a in atts],
    )


@router.get("", response_model=list[ChecklistItemRead])
async def list_items(
    company_id: int,
    year: int,
    month: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[ChecklistItemRead]:
    """해당 회사·연월의 마감 자료 항목 목록(없으면 기본 목록 시드)."""
    await assert_company_access(user, company_id, db)
    stmt = select(CloseChecklistItem).where(
        CloseChecklistItem.company_id == company_id,
        CloseChecklistItem.year == year,
        CloseChecklistItem.month == month,
    )
    items = list((await db.execute(stmt)).scalars().all())

    if not items:  # 최초 진입 시 기본 자료 목록 시드
        for i, (doc_type, title) in enumerate(DEFAULT_DOCS):
            db.add(
                CloseChecklistItem(
                    company_id=company_id,
                    year=year,
                    month=month,
                    doc_type=doc_type,
                    title=title,
                    status="PENDING",
                    is_default=True,
                    sort_order=i,
                    created_by=user.id,
                )
            )
        await db.commit()
        items = list((await db.execute(stmt)).scalars().all())

    items.sort(key=lambda x: (x.sort_order, x.id))
    item_ids = [x.id for x in items]
    att_map: dict[int, list[CloseAttachment]] = {i: [] for i in item_ids}
    if item_ids:
        atts = (
            await db.execute(
                select(CloseAttachment)
                .where(CloseAttachment.checklist_id.in_(item_ids))
                .order_by(CloseAttachment.id)
            )
        ).scalars().all()
        for a in atts:
            att_map[a.checklist_id].append(a)
    return [_to_read(it, att_map.get(it.id, [])) for it in items]


def _month_bounds(year: int, month: int) -> tuple[date, date]:
    start = date(year, month, 1)
    end = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)
    return start, end


@router.get("/readiness")
async def close_readiness(
    company_id: int,
    year: int,
    month: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """마감 자동 준비현황 — 각 doc_type 별로 해당 월 실제 입력 데이터를 집계.

    위 단계(세금계산서·매출·통장·카드·급여 등)에서 실제로 입력된 값을 근거로
    '받아야 할 자료'가 준비됐는지 자동 판정한다. 프론트는 doc_type 으로 링크/아이콘을 매핑.
    status: READY(데이터 있음) | WARN(있으나 확인 필요) | EMPTY(없음) | INFO(참고).
    """
    await assert_company_access(user, company_id, db)
    s, e = _month_bounds(year, month)

    async def _agg(model, date_col, *conds):
        cnt, total = (
            await db.execute(
                select(func.count(), func.coalesce(func.sum(model.total_amount), 0))
                .where(model.company_id == company_id, date_col >= s, date_col < e, *conds)
            )
        ).one()
        return int(cnt), float(total)

    async def _count(model, date_col, *conds) -> int:
        return int(
            (
                await db.execute(
                    select(func.count()).where(
                        model.company_id == company_id, date_col >= s, date_col < e, *conds
                    )
                )
            ).scalar_one()
        )

    # 매출/매입 세금계산서
    sales_cnt, sales_amt = await _agg(TaxInvoice, TaxInvoice.issue_date, TaxInvoice.invoice_type == "ISSUE")
    pur_cnt, pur_amt = await _agg(TaxInvoice, TaxInvoice.issue_date, TaxInvoice.invoice_type == "RECEIVE")
    # 카드·현금매출
    sr_cnt, sr_amt = await _agg(SalesReceipt, SalesReceipt.sale_date)
    # 통장 거래(자금일보)
    bank_cnt = await _count(FundTransaction, FundTransaction.txn_date)
    # 카드내역 + 미매칭
    card_cnt = await _count(CardUsage, CardUsage.usage_date)
    card_unmatched = await _count(CardUsage, CardUsage.usage_date, CardUsage.match_status == "UNMATCHED")
    # 급여
    pay_cnt, pay_net = (
        await db.execute(
            select(func.count(), func.coalesce(func.sum(PayrollRecord.net_pay), 0)).where(
                PayrollRecord.company_id == company_id,
                PayrollRecord.pay_year == year, PayrollRecord.pay_month == month,
            )
        )
    ).one()
    pay_cnt, pay_net = int(pay_cnt), float(pay_net)
    # 원천세: 급여 소득세 + 사업소득 원천징수
    wh_income = float(
        (
            await db.execute(
                select(func.coalesce(func.sum(PayrollRecord.income_tax + PayrollRecord.local_income_tax), 0)).where(
                    PayrollRecord.company_id == company_id,
                    PayrollRecord.pay_year == year, PayrollRecord.pay_month == month,
                )
            )
        ).scalar_one()
    )
    svc_cnt, svc_wh = (
        await db.execute(
            select(func.count(), func.coalesce(func.sum(ServicePayment.withholding_tax), 0)).where(
                ServicePayment.company_id == company_id,
                ServicePayment.payment_date >= s, ServicePayment.payment_date < e,
            )
        )
    ).one()
    svc_cnt, svc_wh = int(svc_cnt), float(svc_wh)
    # 4대보험: 해당 월 입·퇴사(취득/상실) 이벤트
    join_cnt = await _count(Employee, Employee.join_date)
    resign_cnt = await _count(Employee, Employee.resign_date)

    def won(n: float) -> str:
        return f"{round(n):,}원"

    items = [
        {
            "doc_type": "TAX_SALES", "status": "READY" if sales_cnt else "EMPTY",
            "count": sales_cnt, "detail": f"{sales_cnt}건 · 합계 {won(sales_amt)}" if sales_cnt else "입력된 매출 세금계산서 없음",
        },
        {
            "doc_type": "TAX_PURCHASE", "status": "READY" if pur_cnt else "EMPTY",
            "count": pur_cnt, "detail": f"{pur_cnt}건 · 합계 {won(pur_amt)}" if pur_cnt else "입력된 매입 세금계산서 없음",
        },
        {
            "doc_type": "SALES_RECEIPT", "status": "READY" if sr_cnt else "EMPTY",
            "count": sr_cnt, "detail": f"{sr_cnt}건 · 합계 {won(sr_amt)}" if sr_cnt else "카드·현금영수증 매출 없음",
        },
        {
            "doc_type": "BANK", "status": "READY" if bank_cnt else "EMPTY",
            "count": bank_cnt, "detail": f"자금일보 {bank_cnt}건" if bank_cnt else "통장 거래내역 미등록",
        },
        {
            "doc_type": "CARD_USAGE",
            "status": "WARN" if card_unmatched else ("READY" if card_cnt else "EMPTY"),
            "count": card_cnt,
            "detail": (
                f"{card_cnt}건" + (f" · 미매칭 {card_unmatched}건(매칭 필요)" if card_unmatched else " · 매칭 완료")
            ) if card_cnt else "법인카드 사용내역 미등록",
        },
        {
            "doc_type": "PAYROLL", "status": "READY" if pay_cnt else "EMPTY",
            "count": pay_cnt, "detail": f"{pay_cnt}명 · 실지급 {won(pay_net)}" if pay_cnt else "급여 미계산",
        },
        {
            "doc_type": "WITHHOLDING",
            "status": "READY" if (wh_income or svc_wh) else "EMPTY",
            "count": svc_cnt,
            "detail": (
                f"근로 원천세 {won(wh_income)}" + (f" · 사업소득 {svc_cnt}건 {won(svc_wh)}" if svc_cnt else "")
            ) if (wh_income or svc_wh) else "원천징수 대상 없음(급여·사업소득 입력 시 자동 집계)",
        },
        {
            "doc_type": "INSURANCE4",
            "status": "WARN" if (join_cnt or resign_cnt) else "INFO",
            "count": join_cnt + resign_cnt,
            "detail": (
                f"입사 {join_cnt}명 · 퇴사 {resign_cnt}명 → 취득·상실 신고 필요"
            ) if (join_cnt or resign_cnt) else "해당 월 입·퇴사 없음",
        },
    ]
    return {"year": year, "month": month, "items": items}


@router.post("", response_model=ChecklistItemRead, status_code=status.HTTP_201_CREATED)
async def create_item(
    payload: ChecklistItemCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> ChecklistItemRead:
    """커스텀 자료 항목 추가."""
    await assert_company_access(user, payload.company_id, db)
    # 정렬 순서: 해당 월 최대값 + 1
    existing = (
        await db.execute(
            select(CloseChecklistItem.sort_order).where(
                CloseChecklistItem.company_id == payload.company_id,
                CloseChecklistItem.year == payload.year,
                CloseChecklistItem.month == payload.month,
            )
        )
    ).scalars().all()
    nxt = (max(existing) + 1) if existing else 0
    item = CloseChecklistItem(
        company_id=payload.company_id,
        year=payload.year,
        month=payload.month,
        doc_type=payload.doc_type or "ETC",
        title=payload.title,
        status="PENDING",
        is_default=False,
        sort_order=nxt,
        created_by=user.id,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return _to_read(item, [])


@router.put("/{item_id}", response_model=ChecklistItemRead)
async def update_item(
    item_id: int,
    payload: ChecklistItemUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> ChecklistItemRead:
    """항목 상태·메모·제목 수정."""
    item = await db.get(CloseChecklistItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="항목을 찾을 수 없습니다.")
    await assert_company_access(user, item.company_id, db)
    data = payload.model_dump(exclude_unset=True)
    if "status" in data and data["status"] not in ("PENDING", "RECEIVED", "NA"):
        raise HTTPException(status_code=400, detail="상태 값이 올바르지 않습니다.")
    for field, value in data.items():
        setattr(item, field, value)
    await db.commit()
    await db.refresh(item)
    atts = (
        await db.execute(
            select(CloseAttachment).where(CloseAttachment.checklist_id == item.id).order_by(CloseAttachment.id)
        )
    ).scalars().all()
    return _to_read(item, list(atts))


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_item(
    item_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    """항목 삭제(첨부 파일·디스크 파일 동반 삭제)."""
    item = await db.get(CloseChecklistItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="항목을 찾을 수 없습니다.")
    await assert_company_access(user, item.company_id, db)
    atts = (
        await db.execute(select(CloseAttachment).where(CloseAttachment.checklist_id == item.id))
    ).scalars().all()
    cdir = _company_dir(item.company_id, item.year, item.month)
    for a in atts:
        p = os.path.join(cdir, a.stored_name)
        if os.path.isfile(p):
            os.remove(p)
        await db.delete(a)
    await db.delete(item)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{item_id}/files", response_model=AttachmentRead, status_code=status.HTTP_201_CREATED)
async def upload_file(
    item_id: int,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> AttachmentRead:
    """항목에 엑셀/PDF 등 원본 파일 첨부."""
    item = await db.get(CloseChecklistItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="항목을 찾을 수 없습니다.")
    await assert_company_access(user, item.company_id, db)

    ext = os.path.splitext(file.filename or "")[1].lower()[:10]
    if ext not in _ALLOWED_EXT:
        raise HTTPException(
            status_code=400,
            detail="허용되지 않는 형식입니다. (xlsx·xls·csv·pdf·이미지·hwp·zip)",
        )
    data = await file.read()
    if len(data) > settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024:
        raise HTTPException(
            status_code=413, detail=f"{settings.MAX_UPLOAD_SIZE_MB}MB 이하 파일만 업로드할 수 있습니다."
        )

    cdir = _company_dir(item.company_id, item.year, item.month)
    os.makedirs(cdir, exist_ok=True)
    stored = f"{uuid.uuid4().hex}{ext}"
    with open(os.path.join(cdir, stored), "wb") as f:
        f.write(data)

    att = CloseAttachment(
        checklist_id=item.id,
        company_id=item.company_id,
        orig_name=(file.filename or stored)[:255],
        stored_name=stored,
        mime=file.content_type,
        size=len(data),
        uploaded_by=user.id,
    )
    db.add(att)
    if item.status == "PENDING":
        item.status = "RECEIVED"  # 첨부되면 자동으로 '완료' 처리
    await db.commit()
    await db.refresh(att)
    return AttachmentRead.model_validate(att)


@router.get("/files/{att_id}")
async def download_file(
    att_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> FileResponse:
    """첨부 파일 다운로드(회사 접근 권한 필요)."""
    att = await db.get(CloseAttachment, att_id)
    if att is None:
        raise HTTPException(status_code=404, detail="파일을 찾을 수 없습니다.")
    await assert_company_access(user, att.company_id, db)
    item = await db.get(CloseChecklistItem, att.checklist_id)
    if item is None:
        raise HTTPException(status_code=404, detail="항목을 찾을 수 없습니다.")
    path = os.path.join(_company_dir(att.company_id, item.year, item.month), att.stored_name)
    if not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="파일이 존재하지 않습니다.")
    return FileResponse(path, filename=att.orig_name, media_type=att.mime or "application/octet-stream")


@router.delete("/files/{att_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_file(
    att_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    """첨부 파일 삭제."""
    att = await db.get(CloseAttachment, att_id)
    if att is None:
        raise HTTPException(status_code=404, detail="파일을 찾을 수 없습니다.")
    await assert_company_access(user, att.company_id, db)
    item = await db.get(CloseChecklistItem, att.checklist_id)
    if item is not None:
        p = os.path.join(_company_dir(att.company_id, item.year, item.month), att.stored_name)
        if os.path.isfile(p):
            os.remove(p)
    await db.delete(att)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
