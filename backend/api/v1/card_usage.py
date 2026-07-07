"""카드 사용내역(지출) — 업로드·CRUD·통장 매칭·월마감 검증."""

from datetime import date

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import (
    assert_company_access,
    assert_period_open,
    get_current_user,
    get_db,
    require_roles,
)
from api.v1.fund import _read_rows, _to_date, _to_decimal
from models import CardUsage, FundTransaction, User
from schemas.card_usage import CardUsageCreate, CardUsageRead, CardUsageUpdate
from services.card_match import find_match

router = APIRouter()

# 카드명세 컬럼 키워드
_CARD_COL = {
    "date": ["승인일", "이용일", "거래일자", "거래일", "매출일", "결제일", "일자", "날짜", "date"],
    "type": ["카드구분", "구분", "유형", "신용", "체크"],
    "issuer": ["카드사", "발급사", "카드종류", "카드"],
    "merchant": ["가맹점명", "이용가맹점", "가맹점", "상호", "이용하신곳", "거래처", "내용", "적요"],
    "amount": ["승인금액", "이용금액", "청구금액", "결제금액", "거래금액", "합계", "금액", "amount", "승인"],
    "approval": ["승인번호", "승인no", "approval"],
}


def _match_card_col(header: str) -> str | None:
    h = (header or "").strip().replace(" ", "").replace("\n", "").lower()
    for field, keys in _CARD_COL.items():
        for k in keys:
            if k.replace(" ", "").lower() in h:
                return field
    return None


def _find_card_header(rows: list[list]) -> tuple[int, dict[str, int]]:
    for i, row in enumerate(rows[:25]):
        cols: dict[str, int] = {}
        for idx, h in enumerate(row):
            f = _match_card_col(str(h) if h is not None else "")
            if f and f not in cols:
                cols[f] = idx
        if "date" in cols and "amount" in cols:
            return i, cols
    return -1, {}


def _month_bounds(year: int, month: int) -> tuple[date, date]:
    start = date(year, month, 1)
    end = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)
    return start, end


def _detect_type(text: str, default: str) -> str:
    t = (text or "").replace(" ", "")
    if "체크" in t or "debit" in t.lower():
        return "DEBIT"
    if "신용" in t or "credit" in t.lower():
        return "CREDIT"
    return default


# ---------- 목록/CRUD ----------


@router.get("/card-usage", response_model=list[CardUsageRead])
async def list_card_usage(
    company_id: int,
    year: int | None = None,
    month: int | None = None,
    match_status: str | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[CardUsage]:
    """카드 사용내역 목록."""
    await assert_company_access(user, company_id, db)
    stmt = select(CardUsage).where(CardUsage.company_id == company_id)
    if year and month:
        s, e = _month_bounds(year, month)
        stmt = stmt.where(CardUsage.usage_date >= s, CardUsage.usage_date < e)
    if match_status:
        stmt = stmt.where(CardUsage.match_status == match_status)
    stmt = stmt.order_by(CardUsage.usage_date.desc(), CardUsage.id.desc())
    return list((await db.execute(stmt)).scalars().all())


@router.post("/card-usage", response_model=CardUsageRead, status_code=status.HTTP_201_CREATED)
async def create_card_usage(
    payload: CardUsageCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> CardUsage:
    await assert_company_access(user, payload.company_id, db)
    row = CardUsage(**payload.model_dump(), match_status="UNMATCHED", created_by=user.id)
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return row


@router.put("/card-usage/{card_id}", response_model=CardUsageRead)
async def update_card_usage(
    card_id: int,
    payload: CardUsageUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> CardUsage:
    row = await db.get(CardUsage, card_id)
    if row is None:
        raise HTTPException(status_code=404, detail="카드 내역을 찾을 수 없습니다.")
    await assert_company_access(user, row.company_id, db)
    for f, v in payload.model_dump(exclude_unset=True).items():
        setattr(row, f, v)
    await db.commit()
    await db.refresh(row)
    return row


@router.delete("/card-usage/{card_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_card_usage(
    card_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    row = await db.get(CardUsage, card_id)
    if row is None:
        raise HTTPException(status_code=404, detail="카드 내역을 찾을 수 없습니다.")
    await assert_company_access(user, row.company_id, db)
    # 매칭돼 있으면 통장쪽 해제
    if row.matched_fund_txn_id:
        ft = await db.get(FundTransaction, row.matched_fund_txn_id)
        if ft and ft.matched_card_id == row.id:
            ft.matched_card_id = None
    await db.delete(row)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------- 업로드 ----------


@router.post("/card-usage/import")
async def import_card_usage(
    company_id: int = Form(...),
    default_type: str = Form("DEBIT"),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> dict:
    """카드사 명세(엑셀/CSV) 업로드 → 카드 사용내역 적재(중복 스킵)."""
    await assert_company_access(user, company_id, db)
    raw = await file.read()
    try:
        rows = _read_rows(file.filename or "", raw)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=f"파일을 읽을 수 없습니다: {exc}")
    rows = [r for r in rows if any(c not in (None, "") for c in r)]
    header_idx, colmap = _find_card_header(rows)
    if header_idx < 0:
        raise HTTPException(status_code=400, detail="헤더(승인일 + 금액) 열을 찾지 못했습니다.")

    def cell(row, field):
        i = colmap.get(field)
        return row[i] if i is not None and i < len(row) else None

    existing = (
        await db.execute(
            select(CardUsage.usage_date, CardUsage.card_issuer, CardUsage.amount, CardUsage.merchant, CardUsage.approval_no)
            .where(CardUsage.company_id == company_id)
        )
    ).all()
    seen = {(r.usage_date, r.card_issuer or "", float(r.amount), r.merchant or "", r.approval_no or "") for r in existing}

    created = skipped = duplicates = 0
    for row in rows[header_idx + 1:]:
        d = _to_date(cell(row, "date"))
        if d is None:
            skipped += 1
            continue
        amt = _to_decimal(cell(row, "amount"))
        if amt <= 0:
            skipped += 1
            continue
        issuer = (str(cell(row, "issuer")).strip()[:50] if cell(row, "issuer") else None)
        merchant = (str(cell(row, "merchant")).strip()[:200] if cell(row, "merchant") else None)
        approval = (str(cell(row, "approval")).strip()[:40] if cell(row, "approval") else None)
        ctype = _detect_type(str(cell(row, "type") or ""), default_type)
        key = (d, issuer or "", float(amt), merchant or "", approval or "")
        if key in seen:
            duplicates += 1
            continue
        seen.add(key)
        db.add(CardUsage(
            company_id=company_id, card_type=ctype, usage_date=d, card_issuer=issuer,
            merchant=merchant, amount=amt, approval_no=approval, match_status="UNMATCHED",
            created_by=user.id,
        ))
        created += 1
    await db.commit()
    return {"created": created, "skipped": skipped, "duplicates": duplicates}


# ---------- 매칭 ----------


@router.post("/card-usage/match")
async def match_cards(
    company_id: int,
    year: int,
    month: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> dict:
    """체크카드 승인 ↔ 통장(자금일보) 출금 매칭. 신용카드는 결제대기(PENDING) 처리."""
    await assert_company_access(user, company_id, db)
    await assert_period_open(db, company_id, year, month)
    s, e = _month_bounds(year, month)

    cards = list(
        (
            await db.execute(
                select(CardUsage).where(
                    CardUsage.company_id == company_id,
                    CardUsage.usage_date >= s, CardUsage.usage_date < e,
                    CardUsage.match_status == "UNMATCHED",
                ).order_by(CardUsage.amount.desc())
            )
        ).scalars().all()
    )
    # 통장 후보: 월 ±1일 범위의 미매칭 OUT
    from datetime import timedelta
    fund = list(
        (
            await db.execute(
                select(FundTransaction).where(
                    FundTransaction.company_id == company_id,
                    FundTransaction.direction == "OUT",
                    FundTransaction.matched_card_id.is_(None),
                    FundTransaction.txn_date >= s - timedelta(days=1),
                    FundTransaction.txn_date < e + timedelta(days=1),
                )
            )
        ).scalars().all()
    )

    matched = pending = 0
    for card in cards:
        if card.card_type == "CREDIT":
            card.match_status = "PENDING"  # 신용카드는 월 일괄결제 → 개별 통장매칭 대신 결제대기
            pending += 1
            continue
        ft, _sim = find_match(card, fund)
        if ft is not None:
            card.match_status = "MATCHED"
            card.matched_fund_txn_id = ft.id
            ft.matched_card_id = card.id
            matched += 1
    await db.commit()
    return {"matched": matched, "pending": pending, "cards_scanned": len(cards)}


@router.post("/card-usage/unmatch/{card_id}")
async def unmatch_card(
    card_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> dict:
    """매칭 해제."""
    card = await db.get(CardUsage, card_id)
    if card is None:
        raise HTTPException(status_code=404, detail="카드 내역을 찾을 수 없습니다.")
    await assert_company_access(user, card.company_id, db)
    if card.matched_fund_txn_id:
        ft = await db.get(FundTransaction, card.matched_fund_txn_id)
        if ft and ft.matched_card_id == card.id:
            ft.matched_card_id = None
    card.match_status = "UNMATCHED"
    card.matched_fund_txn_id = None
    await db.commit()
    return {"ok": True}


# ---------- 미매칭 큐 / 검증 ----------


@router.get("/card-usage/unmatched")
async def unmatched_queues(
    company_id: int,
    year: int,
    month: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """미매칭 카드승인 + 통장 카드후보 미매칭(검토 큐)."""
    await assert_company_access(user, company_id, db)
    s, e = _month_bounds(year, month)
    cards = list(
        (
            await db.execute(
                select(CardUsage).where(
                    CardUsage.company_id == company_id,
                    CardUsage.usage_date >= s, CardUsage.usage_date < e,
                    CardUsage.match_status != "MATCHED",
                ).order_by(CardUsage.usage_date)
            )
        ).scalars().all()
    )
    fund = list(
        (
            await db.execute(
                select(FundTransaction).where(
                    FundTransaction.company_id == company_id,
                    FundTransaction.direction == "OUT",
                    FundTransaction.is_card_candidate.is_(True),
                    FundTransaction.matched_card_id.is_(None),
                    FundTransaction.txn_date >= s, FundTransaction.txn_date < e,
                ).order_by(FundTransaction.txn_date)
            )
        ).scalars().all()
    )
    return {
        "unmatched_cards": [
            {"id": c.id, "usage_date": c.usage_date.isoformat(), "card_type": c.card_type,
             "merchant": c.merchant, "amount": float(c.amount), "match_status": c.match_status,
             "card_issuer": c.card_issuer}
            for c in cards
        ],
        "review_fund": [
            {"id": f.id, "txn_date": f.txn_date.isoformat(), "counterparty": f.counterparty,
             "amount": float(f.amount), "description": f.description}
            for f in fund
        ],
    }


@router.get("/card-usage/verify")
async def verify_month(
    company_id: int,
    year: int,
    month: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """월마감 검증: 카드승인합계 vs 매칭 통장합계 대사 + 이중계상 크로스체크."""
    await assert_company_access(user, company_id, db)
    s, e = _month_bounds(year, month)
    cards = list(
        (
            await db.execute(
                select(CardUsage).where(
                    CardUsage.company_id == company_id,
                    CardUsage.usage_date >= s, CardUsage.usage_date < e,
                )
            )
        ).scalars().all()
    )
    debit = [c for c in cards if c.card_type == "DEBIT"]
    credit = [c for c in cards if c.card_type == "CREDIT"]
    matched = [c for c in debit if c.match_status == "MATCHED"]
    unmatched_debit = [c for c in debit if c.match_status == "UNMATCHED"]

    # 매칭된 통장 출금 합계
    matched_ids = [c.matched_fund_txn_id for c in matched if c.matched_fund_txn_id]
    fund_matched_total = 0.0
    if matched_ids:
        fts = (await db.execute(select(FundTransaction).where(FundTransaction.id.in_(matched_ids)))).scalars().all()
        fund_matched_total = sum(float(f.amount) for f in fts)

    # 통장 카드후보 미매칭(이중계상 위험/검토)
    review_fund = list(
        (
            await db.execute(
                select(FundTransaction).where(
                    FundTransaction.company_id == company_id,
                    FundTransaction.direction == "OUT",
                    FundTransaction.is_card_candidate.is_(True),
                    FundTransaction.matched_card_id.is_(None),
                    FundTransaction.txn_date >= s, FundTransaction.txn_date < e,
                )
            )
        ).scalars().all()
    )

    card_debit_total = sum(float(c.amount) for c in debit)
    matched_card_total = sum(float(c.amount) for c in matched)
    review_fund_total = sum(float(f.amount) for f in review_fund)

    return {
        "year": year, "month": month,
        "card_debit_total": round(card_debit_total),
        "card_credit_total": round(sum(float(c.amount) for c in credit)),
        "matched_count": len(matched),
        "matched_card_total": round(matched_card_total),
        "matched_fund_total": round(fund_matched_total),
        # 매칭된 카드승인 합계 = 매칭된 통장출금 합계 (일치해야 정상)
        "reconciled": abs(matched_card_total - fund_matched_total) < 1,
        "unmatched_debit_count": len(unmatched_debit),
        "unmatched_debit_total": round(sum(float(c.amount) for c in unmatched_debit)),
        "pending_credit_count": len([c for c in credit if c.match_status == "PENDING"]),
        # 통장에 카드로 보이나 카드내역에 없는 출금(누락 또는 비카드) → 이중계상 검토 대상
        "review_fund_count": len(review_fund),
        "review_fund_total": round(review_fund_total),
    }
