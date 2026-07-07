"""카드매출·현금영수증 엔드포인트 — 수동 업로드(엑셀/CSV) + 집계.

추후 홈택스/카드사 API 연동으로 대체 가능하도록 매출 데이터를 별도 보관.
"""

import csv
import io
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import (
    assert_company_access,
    assert_period_open,
    get_current_user,
    get_db,
    require_roles,
    scoped_company_ids,
)
from models import PeriodClose, SalesReceipt, User
from schemas.sales_receipt import (
    SalesReceiptCreate,
    SalesReceiptRead,
    SalesSide,
    SalesSummary,
)

router = APIRouter()

_VAT_RATE = Decimal("0.1")


def derive_amounts(supply, vat, total) -> tuple[Decimal, Decimal, Decimal]:
    """공급가/세액/합계 중 일부만 있어도 나머지를 채운다(부가세 10%)."""
    s = Decimal(supply or 0)
    v = Decimal(vat or 0)
    t = Decimal(total or 0)
    if t <= 0 and s > 0:
        if v <= 0:
            v = (s * _VAT_RATE).quantize(Decimal("1"))
        t = s + v
    elif t > 0 and s <= 0:
        s = (t / (Decimal(1) + _VAT_RATE)).quantize(Decimal("1"))
        v = t - s
    elif t > 0 and s > 0 and v <= 0:
        v = t - s
    return s, v, t


@router.get("", response_model=list[SalesReceiptRead])
async def list_receipts(
    company_id: int | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
    sale_type: str | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[SalesReceipt]:
    """카드/현금영수증 매출 목록(권한 업체 제한)."""
    stmt = select(SalesReceipt).order_by(SalesReceipt.sale_date.desc(), SalesReceipt.id.desc())
    ids = await scoped_company_ids(user, db, company_id)
    if ids is not None:
        if not ids:
            return []
        stmt = stmt.where(SalesReceipt.company_id.in_(ids))
    if start_date is not None:
        stmt = stmt.where(SalesReceipt.sale_date >= start_date)
    if end_date is not None:
        stmt = stmt.where(SalesReceipt.sale_date <= end_date)
    if sale_type:
        stmt = stmt.where(SalesReceipt.sale_type == sale_type)
    return list((await db.execute(stmt)).scalars().all())


@router.get("/summary", response_model=SalesSummary)
async def summary(
    company_id: int,
    start_date: date,
    end_date: date,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> SalesSummary:
    """기간 카드/현금영수증 매출 집계."""
    company = await assert_company_access(user, company_id, db)
    rows = (
        await db.execute(
            select(SalesReceipt).where(
                SalesReceipt.company_id == company_id,
                SalesReceipt.sale_date >= start_date,
                SalesReceipt.sale_date <= end_date,
            )
        )
    ).scalars().all()
    card = SalesSide()
    cash = SalesSide()
    for r in rows:
        side = cash if r.sale_type == "CASH_RECEIPT" else card
        side.count += 1
        side.supply += Decimal(r.supply_amount)
        side.vat += Decimal(r.vat_amount)
        side.total += Decimal(r.total_amount)
    return SalesSummary(
        company_id=company_id,
        company_name=company.name,
        start_date=start_date,
        end_date=end_date,
        card=card,
        cash=cash,
        total_supply=card.supply + cash.supply,
        total_vat=card.vat + cash.vat,
        total_amount=card.total + cash.total,
    )


@router.post("", response_model=SalesReceiptRead, status_code=status.HTTP_201_CREATED)
async def create_receipt(
    payload: SalesReceiptCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> SalesReceipt:
    """매출 1건 수동 등록."""
    await assert_company_access(user, payload.company_id, db)
    await assert_period_open(db, payload.company_id, payload.sale_date.year, payload.sale_date.month)
    s, v, t = derive_amounts(payload.supply_amount, payload.vat_amount, payload.total_amount)
    if t <= 0:
        raise HTTPException(status_code=400, detail="금액을 입력하세요.")
    rec = SalesReceipt(
        company_id=payload.company_id,
        sale_date=payload.sale_date,
        sale_type=payload.sale_type,
        card_issuer=payload.card_issuer,
        counterparty=payload.counterparty,
        approval_no=payload.approval_no,
        supply_amount=s,
        vat_amount=v,
        total_amount=t,
        memo=payload.memo,
        created_by=user.id,
    )
    db.add(rec)
    await db.commit()
    await db.refresh(rec)
    return rec


# ---------- 엑셀/CSV 업로드 ----------

_COL = {
    "date": ["일자", "날짜", "거래일", "승인일", "매출일", "결제일", "date"],
    "type": ["구분", "유형", "매출구분"],
    "issuer": ["카드사", "발급사", "카드"],
    "approval": ["승인번호", "승인", "approval"],
    "supply": ["공급가액", "공급가", "supply"],
    "vat": ["부가세", "세액", "부가가치세", "vat"],
    "total": ["합계", "총액", "결제금액", "거래금액", "금액", "total"],
    "counterparty": ["가맹점", "거래처", "상호", "내용"],
    "memo": ["메모", "비고", "note"],
}


def _match_col(header: str) -> str | None:
    h = (header or "").strip().replace(" ", "").lower()
    for field, keys in _COL.items():
        for k in keys:
            if k.lower() in h:
                return field
    return None


def _to_decimal(v) -> Decimal:
    if v is None or v == "":
        return Decimal(0)
    if isinstance(v, (int, float, Decimal)):
        return Decimal(str(v))
    s = str(v).replace(",", "").replace("₩", "").replace("원", "").strip()
    if s in ("", "-"):
        return Decimal(0)
    try:
        return Decimal(s)
    except InvalidOperation:
        return Decimal(0)


def _to_date(v) -> date | None:
    if v is None or v == "":
        return None
    if isinstance(v, datetime):
        return v.date()
    if isinstance(v, date):
        return v
    s = str(v).strip().split(" ")[0].split("T")[0]
    for fmt in ("%Y-%m-%d", "%Y.%m.%d", "%Y/%m/%d", "%Y%m%d"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    return None


def _read_rows(filename: str, data: bytes) -> list[list]:
    name = (filename or "").lower()
    if name.endswith(".csv") or name.endswith(".txt"):
        text = data.decode("utf-8-sig", errors="replace")
        return [r for r in csv.reader(io.StringIO(text))]
    from openpyxl import load_workbook

    wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    ws = wb.active
    return [list(row) for row in ws.iter_rows(values_only=True)]


def _detect_type(text, default: str) -> str:
    t = str(text or "").strip()
    if "현금" in t:
        return "CASH_RECEIPT"
    if "카드" in t:
        return "CARD"
    return default


@router.post("/import")
async def import_receipts(
    company_id: int = Form(...),
    default_type: str = Form("CARD"),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> dict:
    """카드/현금영수증 매출 엑셀·CSV 업로드 → 일괄 등록.

    인식 컬럼: 일자, 구분(카드/현금), 공급가액·부가세 또는 합계, 가맹점, 승인번호, 카드사, 메모.
    """
    await assert_company_access(user, company_id, db)
    default_type = "CASH_RECEIPT" if default_type == "CASH_RECEIPT" else "CARD"
    closed = {
        (p.year, p.month)
        for p in (
            await db.execute(
                select(PeriodClose).where(
                    PeriodClose.company_id == company_id, PeriodClose.is_closed.is_(True)
                )
            )
        ).scalars().all()
    }
    raw = await file.read()
    try:
        rows = _read_rows(file.filename or "", raw)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=f"파일을 읽을 수 없습니다: {exc}")
    rows = [r for r in rows if any(c not in (None, "") for c in r)]
    if len(rows) < 2:
        raise HTTPException(status_code=400, detail="데이터 행이 없습니다.")

    header = rows[0]
    colmap: dict[str, int] = {}
    for idx, h in enumerate(header):
        field = _match_col(str(h) if h is not None else "")
        if field and field not in colmap:
            colmap[field] = idx
    if "date" not in colmap:
        raise HTTPException(status_code=400, detail="일자(날짜) 열을 찾을 수 없습니다.")

    def cell(row, field):
        i = colmap.get(field)
        return row[i] if i is not None and i < len(row) else None

    created = skipped = 0
    for row in rows[1:]:
        d = _to_date(cell(row, "date"))
        if d is None:
            skipped += 1
            continue
        if (d.year, d.month) in closed:
            skipped += 1
            continue
        s, v, t = derive_amounts(
            _to_decimal(cell(row, "supply")),
            _to_decimal(cell(row, "vat")),
            _to_decimal(cell(row, "total")),
        )
        if t <= 0:
            skipped += 1
            continue
        stype = _detect_type(cell(row, "type"), default_type)
        db.add(
            SalesReceipt(
                company_id=company_id,
                sale_date=d,
                sale_type=stype,
                card_issuer=(str(cell(row, "issuer")).strip()[:50] if cell(row, "issuer") else None),
                counterparty=(str(cell(row, "counterparty")).strip()[:100] if cell(row, "counterparty") else None),
                approval_no=(str(cell(row, "approval")).strip()[:40] if cell(row, "approval") else None),
                supply_amount=s,
                vat_amount=v,
                total_amount=t,
                memo=(str(cell(row, "memo")).strip()[:200] if cell(row, "memo") else None),
                created_by=user.id,
            )
        )
        created += 1

    await db.commit()
    return {"created": created, "skipped": skipped}


@router.delete("/{receipt_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_receipt(
    receipt_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    """매출 1건 삭제(마감월 잠금)."""
    rec = await db.get(SalesReceipt, receipt_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="내역을 찾을 수 없습니다.")
    await assert_company_access(user, rec.company_id, db)
    await assert_period_open(db, rec.company_id, rec.sale_date.year, rec.sale_date.month)
    await db.delete(rec)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
