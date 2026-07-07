"""자금일보 엔드포인트 — 입출금 내역 + 통화별 잔액 (업체별 권한 스코프)."""

import calendar
import csv
import io
import re
from collections import Counter, defaultdict
from html.parser import HTMLParser
from datetime import date, datetime, time
from decimal import Decimal, InvalidOperation
from types import SimpleNamespace

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import (
    assert_company_access,
    assert_period_open,
    get_current_user,
    get_db,
    require_roles,
    scoped_company_ids,
)
from models import (
    BankFormat,
    Company,
    FundAccount,
    FundCategory,
    FundCurrency,
    FundTransaction,
    PeriodClose,
    RecurringRule,
    User,
)
from services.fund_export import build_fund_xlsx, compute_fund_report
from services.fund_analytics import _add_months, build_forecast
from services import fx as fx_service
from services.card_match import is_card_candidate as _is_card_cand
from schemas.fund import (
    AccountBalance,
    CurrencyBalance,
    FundAccountCreate,
    FundAccountRead,
    FundAccountUpdate,
    FundCategoryCreate,
    FundCategoryRead,
    FundCategoryUpdate,
    FundCreate,
    FundCurrencyCreate,
    FundCurrencyRead,
    FundCurrencyUpdate,
    FundRead,
    FundUpdate,
)
from schemas.recurring import RecurringCreate, RecurringRead, RecurringUpdate

router = APIRouter()


async def _currency_codes(db: AsyncSession, company_id: int | None) -> list[str]:
    """등록된 통화 코드(공통 + 해당 업체), sort_order 순."""
    stmt = select(FundCurrency).where(FundCurrency.is_active.is_(True))
    if company_id is not None:
        stmt = stmt.where(
            (FundCurrency.company_id == company_id) | (FundCurrency.company_id.is_(None))
        )
    stmt = stmt.order_by(FundCurrency.sort_order, FundCurrency.id)
    rows = (await db.execute(stmt)).scalars().all()
    out: list[str] = []
    for r in rows:
        if r.code not in out:
            out.append(r.code)
    return out


@router.get("", response_model=list[FundRead])
async def list_fund(
    response: Response,
    company_id: int | None = None,
    currency: str | None = None,
    account_id: int | None = None,  # 소속 계좌 필터
    start_date: date | None = None,  # 귀속일 시작
    end_date: date | None = None,  # 귀속일 끝
    txn_start_date: date | None = None,  # 입출금일 시작
    txn_end_date: date | None = None,  # 입출금일 끝
    limit: int | None = None,  # 서버 페이지네이션(미지정 시 전체)
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[FundTransaction]:
    """자금 입출금 내역(권한 있는 업체로 제한). 귀속일·입출금일 기간 필터 가능. 최근순.

    limit 지정 시 서버에서 페이지네이션하고 전체 건수를 X-Total-Count 헤더로 반환한다.
    2721건 전체를 매 조회마다 내려주던 것을 방지(원격 접속 속도 개선).
    """
    conds = []
    ids = await scoped_company_ids(user, db, company_id)
    if ids is not None:
        if not ids:
            response.headers["X-Total-Count"] = "0"
            return []
        conds.append(FundTransaction.company_id.in_(ids))
    if currency:
        conds.append(FundTransaction.currency == currency)
    if account_id is not None:
        conds.append(FundTransaction.account_id == account_id)
    # 귀속일(accrual_date, 없으면 txn_date 로 간주)
    accrual = func.coalesce(FundTransaction.accrual_date, FundTransaction.txn_date)
    if start_date is not None:
        conds.append(accrual >= start_date)
    if end_date is not None:
        conds.append(accrual <= end_date)
    # 입출금일(txn_date)
    if txn_start_date is not None:
        conds.append(FundTransaction.txn_date >= txn_start_date)
    if txn_end_date is not None:
        conds.append(FundTransaction.txn_date <= txn_end_date)

    # 페이지네이션 사용 시에만 전체 건수 계산(헤더로 노출)
    if limit is not None:
        total = (
            await db.execute(
                select(func.count()).select_from(FundTransaction).where(*conds)
            )
        ).scalar_one()
        response.headers["X-Total-Count"] = str(total)

    stmt = (
        select(FundTransaction)
        .where(*conds)
        .order_by(
            FundTransaction.txn_date.desc(),
            FundTransaction.txn_time.desc().nullslast(),
            FundTransaction.id.desc(),
        )
        .offset(offset)
    )
    if limit is not None:
        stmt = stmt.limit(limit)
    return list((await db.execute(stmt)).scalars().all())


# ---------- 정기결제 규칙 (예측 엔진) ----------
# 동적 경로 /{txn_id} 보다 먼저 정의.


@router.get("/recurring", response_model=list[RecurringRead])
async def list_recurring(
    company_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[RecurringRule]:
    """정기결제 규칙 목록."""
    await assert_company_access(user, company_id, db)
    stmt = (
        select(RecurringRule)
        .where(RecurringRule.company_id == company_id)
        .order_by(RecurringRule.is_active.desc(), RecurringRule.id.desc())
    )
    return list((await db.execute(stmt)).scalars().all())


@router.post("/recurring", response_model=RecurringRead, status_code=status.HTTP_201_CREATED)
async def create_recurring(
    payload: RecurringCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> RecurringRule:
    """정기결제 규칙 등록."""
    await assert_company_access(user, payload.company_id, db)
    rule = RecurringRule(**payload.model_dump(), is_active=True, created_by=user.id)
    db.add(rule)
    await db.commit()
    await db.refresh(rule)
    return rule


def _norm_cp(s: str | None) -> str:
    return (s or "").strip().lower()


@router.get("/recurring/suggestions")
async def recurring_suggestions(
    company_id: int,
    months_lookback: int = 6,
    min_months: int = 3,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[dict]:
    """반복되는 지출을 자동 감지해 정기결제 등록 후보를 제안.

    같은 거래처의 출금이 최근 months_lookback 개월 중 min_months 이상 서로 다른 달에
    나타나면 매월 정기결제 후보로 본다. 이미 등록된 정기결제(거래처/이름 일치)는 제외.
    """
    await assert_company_access(user, company_id, db)
    today = date.today()
    start = _add_months(date(today.year, today.month, 1), -months_lookback)

    rows = list(
        (
            await db.execute(
                select(FundTransaction).where(
                    FundTransaction.company_id == company_id,
                    FundTransaction.direction == "OUT",
                    FundTransaction.txn_date >= start,
                    FundTransaction.counterparty.is_not(None),
                )
            )
        ).scalars().all()
    )
    rules = list(
        (await db.execute(select(RecurringRule).where(RecurringRule.company_id == company_id))).scalars().all()
    )
    existing = {_norm_cp(r.counterparty) for r in rules if r.counterparty} | {_norm_cp(r.name) for r in rules}

    groups: dict[str, list] = defaultdict(list)
    for r in rows:
        groups[r.counterparty.strip()].append(r)

    out: list[dict] = []
    for cp, items in groups.items():
        if _norm_cp(cp) in existing:
            continue
        months = {(t.txn_date.year, t.txn_date.month) for t in items}
        if len(months) < min_months:
            continue
        amounts = sorted(float(t.amount) for t in items)
        amount = amounts[len(amounts) // 2]  # 중앙값
        anchor_day = Counter(t.txn_date.day for t in items).most_common(1)[0][0]
        cat_counter = Counter(t.category for t in items if t.category)
        category = cat_counter.most_common(1)[0][0] if cat_counter else None
        currency = Counter(t.currency for t in items).most_common(1)[0][0]
        start_date = min(t.txn_date for t in items)
        out.append({
            "name": cp,
            "direction": "OUT",
            "currency": currency,
            "amount": round(amount),
            "category": category,
            "counterparty": cp,
            "period": "MONTHLY",
            "anchor_day": int(anchor_day),
            "start_date": start_date.isoformat(),
            "occurrences": len(items),
            "months": len(months),
            "avg_amount": round(sum(amounts) / len(amounts)),
        })
    out.sort(key=lambda x: (x["months"], x["occurrences"]), reverse=True)
    return out[:50]


@router.put("/recurring/{rule_id}", response_model=RecurringRead)
async def update_recurring(
    rule_id: int,
    payload: RecurringUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> RecurringRule:
    """정기결제 규칙 수정."""
    rule = await db.get(RecurringRule, rule_id)
    if rule is None:
        raise HTTPException(status_code=404, detail="정기결제를 찾을 수 없습니다.")
    await assert_company_access(user, rule.company_id, db)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(rule, field, value)
    await db.commit()
    await db.refresh(rule)
    return rule


@router.delete("/recurring/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_recurring(
    rule_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    """정기결제 규칙 삭제."""
    rule = await db.get(RecurringRule, rule_id)
    if rule is None:
        raise HTTPException(status_code=404, detail="정기결제를 찾을 수 없습니다.")
    await assert_company_access(user, rule.company_id, db)
    await db.delete(rule)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------- 자금 흐름 분석 ----------


@router.get("/analytics/summary")
async def analytics_summary(
    company_id: int,
    start_date: date,
    end_date: date,
    currency: str | None = None,
    base: str | None = None,  # "KRW" 지정 시 전 통화를 원화로 환산 통합
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """기간 자금 사용 통계: 항목별·거래처별·태그별 + 월별 추이.

    base="KRW" 면 USD/USDT 를 거래일 환율로 원화 환산해 통합 집계.
    """
    await assert_company_access(user, company_id, db)
    krw_mode = (base or "").upper() == "KRW"
    stmt = select(FundTransaction).where(
        FundTransaction.company_id == company_id,
        FundTransaction.txn_date >= start_date,
        FundTransaction.txn_date <= end_date,
    )
    if currency and not krw_mode:
        stmt = stmt.where(FundTransaction.currency == currency)
    rows = list((await db.execute(stmt)).scalars().all())

    fx_cached = await fx_service.ensure_rates(db, start_date, end_date) if krw_mode else {}

    by_cat: dict[str, dict] = {}
    by_cp: dict[str, float] = {}
    by_tag: dict[str, float] = {}
    monthly: dict[str, dict] = {}
    for r in rows:
        amt = float(r.amount)
        if krw_mode:
            conv = fx_service.to_krw(amt, r.currency, fx_service.rate_on(fx_cached, r.txn_date))
            if conv is None:
                continue  # 환산 불가 통화(BTC 등)는 통합 집계에서 제외
            amt = conv
        is_out = r.direction == "OUT"
        if is_out:
            cat = r.category or "(미분류)"
            c = by_cat.setdefault(cat, {"category": cat, "out": 0.0, "count": 0})
            c["out"] += amt
            c["count"] += 1
            if r.counterparty:
                by_cp[r.counterparty] = by_cp.get(r.counterparty, 0.0) + amt
        for t in (r.tags or []):
            by_tag[t] = by_tag.get(t, 0.0) + (amt if is_out else 0.0)
        ym = f"{r.txn_date.year}-{r.txn_date.month:02d}"
        m = monthly.setdefault(ym, {"ym": ym, "in": 0.0, "out": 0.0})
        m["in" if not is_out else "out"] += amt

    by_category = sorted(by_cat.values(), key=lambda x: x["out"], reverse=True)
    by_counterparty = sorted(
        [{"counterparty": k, "out": v} for k, v in by_cp.items()],
        key=lambda x: x["out"], reverse=True,
    )[:10]
    by_tags = sorted(
        [{"tag": k, "out": v} for k, v in by_tag.items()],
        key=lambda x: x["out"], reverse=True,
    )
    monthly_list = [
        {"ym": v["ym"], "in": round(v["in"]), "out": round(v["out"]), "net": round(v["in"] - v["out"])}
        for v in sorted(monthly.values(), key=lambda x: x["ym"])
    ]
    return {
        "base": "KRW" if krw_mode else (currency or "ALL"),
        "by_category": [{"category": c["category"], "out": round(c["out"]), "count": c["count"]} for c in by_category],
        "by_counterparty": [{"counterparty": c["counterparty"], "out": round(c["out"])} for c in by_counterparty],
        "by_tag": [{"tag": c["tag"], "out": round(c["out"])} for c in by_tags],
        "monthly": monthly_list,
    }


@router.get("/analytics/forecast")
async def analytics_forecast(
    company_id: int,
    currency: str | None = None,
    horizon_months: int = 6,
    base: str | None = None,  # "KRW" 지정 시 전 통화를 원화로 환산 통합
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """정기결제 기반 향후 자금 예측 + 런웨이. base="KRW" 면 전 통화 원화 환산."""
    await assert_company_access(user, company_id, db)
    krw_mode = (base or "").upper() == "KRW"
    cur = "KRW" if krw_mode else (currency or (await _currency_codes(db, company_id) or ["KRW"])[0])
    horizon = max(1, min(horizon_months, 24))
    today = date.today()

    all_rules = list(
        (await db.execute(select(RecurringRule).where(RecurringRule.company_id == company_id))).scalars().all()
    )

    if krw_mode:
        # 향후 환산은 최신 환율 기준
        rate, rate_date = await fx_service.latest_rate(db)
        bal_rows = list(
            (await db.execute(select(FundTransaction).where(FundTransaction.company_id == company_id))).scalars().all()
        )
        current_balance = 0.0
        for r in bal_rows:
            v = fx_service.to_krw(float(r.amount), r.currency, rate)
            if v is None:
                continue
            current_balance += v if r.direction == "IN" else -v
        # 규칙도 원화 환산본으로 변환
        conv_rules = []
        for r in all_rules:
            amt = fx_service.to_krw(float(r.amount), r.currency, rate)
            if amt is None:
                continue
            conv_rules.append(SimpleNamespace(
                is_active=r.is_active, currency="KRW", amount=amt, direction=r.direction,
                period=r.period, anchor_day=r.anchor_day, weekday=r.weekday,
                start_date=r.start_date, end_date=r.end_date, name=r.name,
                category=r.category, counterparty=r.counterparty,
            ))
        result = build_forecast(conv_rules, "KRW", current_balance, horizon, today)
        result["fx_rate"] = round(rate, 2)
        result["fx_rate_date"] = rate_date.isoformat() if rate_date else None
        return result

    # 통화별
    bal_rows = list(
        (
            await db.execute(
                select(FundTransaction).where(
                    FundTransaction.company_id == company_id,
                    FundTransaction.currency == cur,
                )
            )
        ).scalars().all()
    )
    current_balance = sum(
        (float(r.amount) if r.direction == "IN" else -float(r.amount)) for r in bal_rows
    )
    return build_forecast(all_rules, cur, current_balance, horizon, today)


@router.get("/balance", response_model=list[CurrencyBalance])
async def fund_balance(
    company_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[CurrencyBalance]:
    """업체의 통화별 잔액(입금합-출금합). 등록 통화 + 거래에 존재하는 통화 모두 포함.

    2721건 전체를 파이썬으로 집계하던 것을 SQL GROUP BY 로 대체(수 건만 반환).
    """
    await assert_company_access(user, company_id, db)
    grouped = (
        await db.execute(
            select(
                FundTransaction.currency,
                FundTransaction.direction,
                func.sum(FundTransaction.amount),
            )
            .where(FundTransaction.company_id == company_id)
            .group_by(FundTransaction.currency, FundTransaction.direction)
        )
    ).all()

    codes = await _currency_codes(db, company_id)  # 등록 통화(순서 유지)
    agg: dict[str, dict[str, Decimal]] = {
        c: {"in": Decimal(0), "out": Decimal(0)} for c in codes
    }
    for cur, direction, total in grouped:
        a = agg.setdefault(cur, {"in": Decimal(0), "out": Decimal(0)})
        a["in" if direction == "IN" else "out"] += Decimal(total or 0)

    return [
        CurrencyBalance(
            currency=cur,
            in_total=agg[cur]["in"],
            out_total=agg[cur]["out"],
            balance=agg[cur]["in"] - agg[cur]["out"],
        )
        for cur in agg
    ]


# ---------- 통화(화폐) 관리 ----------
@router.get("/currencies", response_model=list[FundCurrencyRead])
async def list_currencies(
    company_id: int | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[FundCurrency]:
    """등록된 통화 목록(공통 + 해당 업체). 같은 코드는 1개만(업체 전용이 공통보다 우선)."""
    stmt = select(FundCurrency).where(FundCurrency.is_active.is_(True))
    if company_id is not None:
        stmt = stmt.where(
            (FundCurrency.company_id == company_id) | (FundCurrency.company_id.is_(None))
        )
    stmt = stmt.order_by(FundCurrency.sort_order, FundCurrency.id)
    rows = list((await db.execute(stmt)).scalars().all())
    # 코드 중복 제거: 업체 전용(company_id 있음)을 공통(NULL)보다 우선
    by_code: dict[str, FundCurrency] = {}
    for r in rows:
        cur = by_code.get(r.code)
        if cur is None or (cur.company_id is None and r.company_id is not None):
            by_code[r.code] = r
    # 원래 정렬 순서 유지
    seen: set[str] = set()
    deduped: list[FundCurrency] = []
    for r in rows:
        if r.code in seen:
            continue
        seen.add(r.code)
        deduped.append(by_code[r.code])
    return deduped


@router.post("/currencies", response_model=FundCurrencyRead, status_code=status.HTTP_201_CREATED)
async def create_currency(
    payload: FundCurrencyCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> FundCurrency:
    """통화(화폐) 등록."""
    if payload.company_id is not None:
        await assert_company_access(user, payload.company_id, db)
    data = payload.model_dump()
    data["code"] = str(data["code"]).strip().upper()
    # 중복 방지: 같은 코드가 공통(NULL) 또는 해당 업체에 이미 있으면 거부
    dup = (
        await db.execute(
            select(FundCurrency).where(
                FundCurrency.code == data["code"],
                FundCurrency.is_active.is_(True),
                (FundCurrency.company_id.is_(None))
                | (FundCurrency.company_id == payload.company_id),
            )
        )
    ).scalars().first()
    if dup is not None:
        raise HTTPException(status_code=400, detail=f"이미 등록된 통화입니다: {data['code']}")
    cur = FundCurrency(**data, created_by=user.id)
    db.add(cur)
    await db.commit()
    await db.refresh(cur)
    return cur


@router.put("/currencies/{cur_id}", response_model=FundCurrencyRead)
async def update_currency(
    cur_id: int,
    payload: FundCurrencyUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> FundCurrency:
    cur = await db.get(FundCurrency, cur_id)
    if cur is None:
        raise HTTPException(status_code=404, detail="통화를 찾을 수 없습니다.")
    if cur.company_id is not None:
        await assert_company_access(user, cur.company_id, db)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(cur, field, value)
    await db.commit()
    await db.refresh(cur)
    return cur


@router.delete("/currencies/{cur_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_currency(
    cur_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    """통화 삭제(거래에 이미 쓰인 통화는 거래에 그대로 남음)."""
    cur = await db.get(FundCurrency, cur_id)
    if cur is None:
        raise HTTPException(status_code=404, detail="통화를 찾을 수 없습니다.")
    if cur.company_id is not None:
        await assert_company_access(user, cur.company_id, db)
    await db.delete(cur)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------- 계좌(통장) 관리 ----------
@router.get("/accounts", response_model=list[FundAccountRead])
async def list_accounts(
    company_id: int,
    include_inactive: bool = False,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[FundAccount]:
    """업체 계좌 목록."""
    await assert_company_access(user, company_id, db)
    stmt = select(FundAccount).where(FundAccount.company_id == company_id)
    if not include_inactive:
        stmt = stmt.where(FundAccount.is_active.is_(True))
    stmt = stmt.order_by(FundAccount.sort_order, FundAccount.id)
    return list((await db.execute(stmt)).scalars().all())


@router.post("/accounts", response_model=FundAccountRead, status_code=status.HTTP_201_CREATED)
async def create_account(
    payload: FundAccountCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> FundAccount:
    """계좌 등록."""
    await assert_company_access(user, payload.company_id, db)
    data = payload.model_dump()
    data["currency"] = str(data.get("currency") or "KRW").strip().upper()
    acc = FundAccount(**data, created_by=user.id)
    db.add(acc)
    await db.commit()
    await db.refresh(acc)
    return acc


@router.put("/accounts/{account_id}", response_model=FundAccountRead)
async def update_account(
    account_id: int,
    payload: FundAccountUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> FundAccount:
    acc = await db.get(FundAccount, account_id)
    if acc is None:
        raise HTTPException(status_code=404, detail="계좌를 찾을 수 없습니다.")
    await assert_company_access(user, acc.company_id, db)
    for field, value in payload.model_dump(exclude_unset=True).items():
        if field == "currency" and value:
            value = str(value).strip().upper()
        setattr(acc, field, value)
    await db.commit()
    await db.refresh(acc)
    return acc


@router.delete("/accounts/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_account(
    account_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    """계좌 삭제. 이미 거래가 연결돼 있으면 거래의 account_id 만 해제(거래는 보존)."""
    acc = await db.get(FundAccount, account_id)
    if acc is None:
        raise HTTPException(status_code=404, detail="계좌를 찾을 수 없습니다.")
    await assert_company_access(user, acc.company_id, db)
    used = (
        await db.execute(
            select(func.count())
            .select_from(FundTransaction)
            .where(FundTransaction.account_id == account_id)
        )
    ).scalar_one()
    if used:
        # 거래는 남기고 소속만 해제(미지정 버킷으로 이동)
        await db.execute(
            FundTransaction.__table__.update()
            .where(FundTransaction.account_id == account_id)
            .values(account_id=None)
        )
    await db.delete(acc)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/accounts/balance", response_model=list[AccountBalance])
async def accounts_balance(
    company_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[AccountBalance]:
    """계좌별 잔액(입금합-출금합). 등록 계좌 전체 + 계좌 미지정(account_id=None) 버킷 포함."""
    await assert_company_access(user, company_id, db)
    accounts = list(
        (
            await db.execute(
                select(FundAccount)
                .where(FundAccount.company_id == company_id)
                .order_by(FundAccount.sort_order, FundAccount.id)
            )
        ).scalars().all()
    )
    grouped = (
        await db.execute(
            select(
                FundTransaction.account_id,
                FundTransaction.direction,
                func.sum(FundTransaction.amount),
            )
            .where(FundTransaction.company_id == company_id)
            .group_by(FundTransaction.account_id, FundTransaction.direction)
        )
    ).all()

    agg: dict[int | None, dict[str, Decimal]] = {}
    for acc_id, direction, total in grouped:
        a = agg.setdefault(acc_id, {"in": Decimal(0), "out": Decimal(0)})
        a["in" if direction == "IN" else "out"] += Decimal(total or 0)

    out: list[AccountBalance] = []
    for acc in accounts:
        a = agg.get(acc.id, {"in": Decimal(0), "out": Decimal(0)})
        out.append(
            AccountBalance(
                account_id=acc.id, name=acc.name, bank_name=acc.bank_name,
                currency=acc.currency, in_total=a["in"], out_total=a["out"],
                balance=a["in"] - a["out"],
            )
        )
    # 계좌 미지정 거래가 있으면 별도 버킷
    if None in agg:
        a = agg[None]
        out.append(
            AccountBalance(
                account_id=None, name="계좌 미지정", bank_name=None, currency="",
                in_total=a["in"], out_total=a["out"], balance=a["in"] - a["out"],
            )
        )
    return out


# ---------- 항목(분류) 관리 ----------
# /categories 를 /{txn_id} 보다 먼저 정의(경로 명확화).
@router.get("/categories", response_model=list[FundCategoryRead])
async def list_categories(
    company_id: int | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[FundCategory]:
    """자금 항목 목록(공통 + 해당 업체)."""
    stmt = select(FundCategory).where(FundCategory.is_active.is_(True))
    if company_id is not None:
        stmt = stmt.where(
            (FundCategory.company_id == company_id) | (FundCategory.company_id.is_(None))
        )
    stmt = stmt.order_by(
        FundCategory.group_name.is_(None),  # 대분류 있는 항목 먼저
        FundCategory.group_name,
        FundCategory.sort_order,
        FundCategory.id,
    )
    return list((await db.execute(stmt)).scalars().all())


@router.post("/categories", response_model=FundCategoryRead, status_code=status.HTTP_201_CREATED)
async def create_category(
    payload: FundCategoryCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> FundCategory:
    """자금 항목 등록."""
    if payload.company_id is not None:
        await assert_company_access(user, payload.company_id, db)
    cat = FundCategory(**payload.model_dump(), created_by=user.id)
    db.add(cat)
    await db.commit()
    await db.refresh(cat)
    return cat


@router.put("/categories/{cat_id}", response_model=FundCategoryRead)
async def update_category(
    cat_id: int,
    payload: FundCategoryUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> FundCategory:
    """자금 항목 수정."""
    cat = await db.get(FundCategory, cat_id)
    if cat is None:
        raise HTTPException(status_code=404, detail="항목을 찾을 수 없습니다.")
    if cat.company_id is not None:
        await assert_company_access(user, cat.company_id, db)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(cat, field, value)
    await db.commit()
    await db.refresh(cat)
    return cat


@router.delete("/categories/{cat_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_category(
    cat_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    """자금 항목 삭제."""
    cat = await db.get(FundCategory, cat_id)
    if cat is None:
        raise HTTPException(status_code=404, detail="항목을 찾을 수 없습니다.")
    if cat.company_id is not None:
        await assert_company_access(user, cat.company_id, db)
    await db.delete(cat)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


async def _load_fund_range(
    db: AsyncSession, company_id: int, start: date, end: date, *, basis: str = "txn"
) -> tuple[list[dict], dict]:
    """기간 거래(dict 리스트)와 기간 시작 이전 누적 잔액(opening)을 반환.

    basis="txn"(기본): 입출금일(txn_date) 기준으로 집계.
    basis="accrual": 귀속일(accrual_date, 없으면 txn_date) 기준.
    반환 dict의 "txn_date" 키에는 basis 에 따른 '유효일(그룹 기준일)'이 담긴다.
    """
    eff_col = (
        func.coalesce(FundTransaction.accrual_date, FundTransaction.txn_date)
        if basis == "accrual"
        else FundTransaction.txn_date
    )
    rows = (
        await db.execute(
            select(FundTransaction)
            .where(
                FundTransaction.company_id == company_id,
                eff_col <= end,
            )
            .order_by(
                eff_col,
                FundTransaction.txn_time.asc().nullslast(),
                FundTransaction.id,
            )
        )
    ).scalars().all()
    opening = {"KRW": 0.0, "USD": 0.0, "USDT": 0.0}
    txns: list[dict] = []
    for r in rows:
        eff = (r.accrual_date or r.txn_date) if basis == "accrual" else r.txn_date
        amt = float(r.amount)
        signed = amt if r.direction == "IN" else -amt
        if eff < start:
            opening[r.currency] = opening.get(r.currency, 0.0) + signed
        else:
            txns.append({
                "txn_date": eff,  # 그룹 기준일(귀속일 또는 입출금일)
                "currency": r.currency,
                "direction": r.direction,
                "amount": amt,
                "category": r.category,
                "counterparty": r.counterparty,
                "description": r.description,
            })
    return txns, opening


@router.get("/summary")
async def fund_period_summary(
    company_id: int,
    start_date: date,
    end_date: date,
    currency: str | None = None,
    basis: str = "txn",  # txn(입출금일, 기본) | accrual(귀속일)
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """조회기간 통화별 요약: 전기이월(opening)·입금합·출금합·순증감·기말잔액.

    잔액 표시(전일잔액 반영)와 기간 총 입출금에 사용. 입출금일 기준(기본).
    """
    await assert_company_access(user, company_id, db)
    txns, opening = await _load_fund_range(db, company_id, start_date, end_date, basis=basis)
    codes = set(opening.keys()) | {t["currency"] for t in txns}
    if currency:
        codes = {currency}
    out: dict[str, dict] = {}
    for cur in codes:
        inc = sum(t["amount"] for t in txns if t["currency"] == cur and t["direction"] == "IN")
        dec = sum(t["amount"] for t in txns if t["currency"] == cur and t["direction"] == "OUT")
        op = float(opening.get(cur, 0.0))
        if op == 0 and inc == 0 and dec == 0:
            continue  # 거래·이월 모두 0인 통화는 생략
        out[cur] = {
            "opening": op, "in_total": inc, "out_total": dec,
            "net": inc - dec, "closing": op + inc - dec,
        }
    return {"start": start_date.isoformat(), "end": end_date.isoformat(), "currencies": out}


@router.get("/report")
async def fund_report(
    company_id: int,
    start_date: date,
    end_date: date,
    basis: str = "txn",  # txn(입출금일, 기본) | accrual(귀속일)
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """기간 자금일보 미리보기 데이터(일자별). 기본 입출금일 기준."""
    company = await assert_company_access(user, company_id, db)
    txns, opening = await _load_fund_range(db, company_id, start_date, end_date, basis=basis)
    return compute_fund_report(company.name, start_date, end_date, txns, opening)


@router.get("/export")
async def export_fund_xlsx(
    company_id: int,
    start_date: date,
    end_date: date,
    basis: str = "txn",  # txn(입출금일, 기본) | accrual(귀속일)
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """기간 자금일보를 엑셀(일자별 시트, 자금일보 양식)로 출력. 기본 입출금일 기준."""
    company = await assert_company_access(user, company_id, db)
    txns, opening = await _load_fund_range(db, company_id, start_date, end_date, basis=basis)
    data = build_fund_xlsx(company.name, start_date, end_date, txns, opening)
    fname = f"fund_report_{start_date}_{end_date}.xlsx"
    return StreamingResponse(
        io.BytesIO(data),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@router.post("", response_model=FundRead, status_code=status.HTTP_201_CREATED)
async def create_fund(
    payload: FundCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> FundTransaction:
    """자금 입출금 등록(권한 있는 업체에만). 항목 미지정 시 같은 거래처 이력으로 자동 분류."""
    await assert_company_access(user, payload.company_id, db)
    await assert_period_open(db, payload.company_id, payload.txn_date.year, payload.txn_date.month)
    data = payload.model_dump()
    if not data.get("accrual_date"):
        data["accrual_date"] = data["txn_date"]  # 귀속일 미지정 시 입출금일과 동일
    if not data.get("category") and data.get("counterparty"):
        cmap = await _counterparty_category_map(db, payload.company_id)
        sug = cmap.get(data["counterparty"].strip())
        if sug:
            data["category"] = sug  # 자동 분류 → category_edited 는 기본 False 유지
    txn = FundTransaction(**data, created_by=user.id)
    db.add(txn)
    await db.commit()
    await db.refresh(txn)
    return txn


async def _counterparty_category_map(db: AsyncSession, company_id: int) -> dict[str, str]:
    """거래처 → 항목 매핑. 사용자가 직접 수정한 항목을 우선, 그다음 최근 항목."""
    rows = (
        await db.execute(
            select(
                FundTransaction.counterparty,
                FundTransaction.category,
                FundTransaction.category_edited,
            )
            .where(
                FundTransaction.company_id == company_id,
                FundTransaction.category.is_not(None),
                FundTransaction.counterparty.is_not(None),
            )
            .order_by(FundTransaction.category_edited.desc(), FundTransaction.id.desc())
        )
    ).all()
    m: dict[str, str] = {}
    for cp, cat, _edited in rows:
        key = (cp or "").strip()
        if key and key not in m:
            m[key] = cat
    return m


@router.post("/auto-categorize")
async def auto_categorize(
    company_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> dict:
    """미분류 거래를 같은 거래처의 이전 항목으로 일괄 자동 분류(수정 항목은 건드리지 않음)."""
    await assert_company_access(user, company_id, db)
    cmap = await _counterparty_category_map(db, company_id)
    rows = (
        await db.execute(
            select(FundTransaction).where(
                FundTransaction.company_id == company_id,
                FundTransaction.category.is_(None),
                FundTransaction.counterparty.is_not(None),
            )
        )
    ).scalars().all()
    updated = 0
    for r in rows:
        sug = cmap.get((r.counterparty or "").strip())
        if sug:
            r.category = sug  # 자동 분류 → category_edited 유지(False)
            updated += 1
    await db.commit()
    return {"updated": updated}


@router.put("/{txn_id}", response_model=FundRead)
async def update_fund(
    txn_id: int,
    payload: FundUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> FundTransaction:
    """자금 입출금 수정(메모·금액·구분 등). 소속 업체 권한 검사."""
    txn = await db.get(FundTransaction, txn_id)
    if txn is None:
        raise HTTPException(status_code=404, detail="내역을 찾을 수 없습니다.")
    await assert_company_access(user, txn.company_id, db)
    await assert_period_open(db, txn.company_id, txn.txn_date.year, txn.txn_date.month)
    new_date = payload.txn_date
    if new_date is not None and (new_date.year, new_date.month) != (txn.txn_date.year, txn.txn_date.month):
        await assert_period_open(db, txn.company_id, new_date.year, new_date.month)
    data = payload.model_dump(exclude_unset=True)
    if "category" in data:
        txn.category_edited = True  # 사용자가 직접 항목 지정/변경
    for field, value in data.items():
        setattr(txn, field, value)
    await db.commit()
    await db.refresh(txn)
    return txn


# ---------- 엑셀/CSV 통장내역 일괄 입력 ----------

# 순서 주의: 입출금구분/입금/출금액을 일반 '금액'보다 먼저 매칭('금액'이 '입금액'의 부분문자열).
# 잔액(거래후잔액)은 금액으로 오인하지 않도록 별도 키로 흡수.
_COL = {
    "date": ["거래일자", "거래일시", "거래일", "일자", "날짜", "일시", "date"],
    "time": ["거래시간", "거래시각", "시간", "시각", "time"],
    "currency": ["통화", "화폐", "currency"],
    "balance": ["거래후잔액", "거래후 잔액", "잔액", "balance"],
    "direction": ["입출금구분", "입출구분", "입출금", "거래구분", "구분", "유형"],
    "in_amt": ["입금액", "입금금액", "입금", "맡기신금액", "받으신금액", "예치금액"],
    "out_amt": ["출금액", "출금금액", "출금", "찾으신금액", "지급액", "결제금액"],
    "amount": ["거래금액", "금액", "amount"],
    "counterparty": [
        "통장표시내용", "거래내용", "거래기록사항", "적요", "내용", "기재내용",
        "거래처", "보낸분", "받는분", "의뢰인", "수취인", "가맹점", "지갑",
    ],
    "memo": ["거래메모", "메모", "비고", "note"],
}


def _match_col(header: str) -> str | None:
    h = (header or "").strip().replace(" ", "").replace("\n", "").lower()
    for field, keys in _COL.items():
        for k in keys:
            if k.replace(" ", "").lower() in h:
                return field
    return None


def _to_decimal(v) -> Decimal:
    if v is None or v == "":
        return Decimal(0)
    if isinstance(v, (int, float, Decimal)):
        return Decimal(str(v))
    s = str(v).strip()
    neg = s.startswith("(") and s.endswith(")")  # (1,000) = 음수 표기
    if s.lstrip().startswith("-"):
        neg = True
    s = re.sub(r"[^0-9.]", "", s)  # 숫자/소수점만 남김
    if s in ("", "."):
        return Decimal(0)
    try:
        d = Decimal(s)
    except InvalidOperation:
        return Decimal(0)
    return -d if neg else d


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


def _time_from(v) -> time | None:
    """셀에서 거래 시각을 추출. datetime/time 객체 또는 'HH:MM[:SS]' 문자열 지원."""
    if v is None or v == "":
        return None
    if isinstance(v, datetime):
        t = v.time()
        return None if (t.hour == 0 and t.minute == 0 and t.second == 0) else t
    if isinstance(v, time):
        return v
    s = str(v).strip()
    # 합쳐진 일시("2026-06-29 14:30:00")면 시간부만, 단독 시각이면 그대로
    if " " in s:
        s = s.split(" ", 1)[1]
    elif "T" in s:
        s = s.split("T", 1)[1]
    s = s.strip().split("+")[0].split(".")[0]  # 타임존/밀리초 제거
    for fmt in ("%H:%M:%S", "%H:%M"):
        try:
            return datetime.strptime(s, fmt).time()
        except ValueError:
            continue
    return None


def _decode_best(data: bytes) -> str:
    """한국 은행 파일 인코딩 자동 판별(utf-8/BOM/cp949/euc-kr)."""
    for enc in ("utf-8-sig", "utf-8", "cp949", "euc-kr"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


class _HTMLTableParser(HTMLParser):
    """HTML 표를 행 리스트로 추출(중첩 표는 각각 별도 수집)."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.tables: list[list[list[str]]] = []
        self._table: list[list[str]] | None = None
        self._row: list[str] | None = None
        self._cell: list[str] | None = None

    def handle_starttag(self, tag, attrs):  # noqa: D102
        t = tag.lower()
        if t == "table":
            self._table = []
            self.tables.append(self._table)
        elif t == "tr" and self._table is not None:
            self._row = []
            self._table.append(self._row)
        elif t in ("td", "th") and self._row is not None:
            self._cell = []
        elif t == "br" and self._cell is not None:
            self._cell.append(" ")

    def handle_data(self, data):  # noqa: D102
        if self._cell is not None:
            self._cell.append(data)

    def handle_endtag(self, tag):  # noqa: D102
        t = tag.lower()
        if t in ("td", "th") and self._cell is not None and self._row is not None:
            self._row.append("".join(self._cell).replace("\xa0", " ").strip())
            self._cell = None
        elif t == "tr":
            self._row = None
        elif t == "table":
            self._table = None


def _read_html_table(data: bytes) -> list[list]:
    """HTML(표) 파일 → 행 리스트. 셀 수가 가장 많은 표를 데이터 표로 선택."""
    parser = _HTMLTableParser()
    parser.feed(_decode_best(data))
    tables = [[r for r in t if r] for t in parser.tables if t]
    tables = [t for t in tables if t]
    if not tables:
        raise ValueError("HTML 표를 찾지 못했습니다.")
    best = max(tables, key=lambda t: sum(len(r) for r in t))
    return [list(r) for r in best]


def _looks_html(data: bytes) -> bool:
    head = data[:2048].lstrip().lower()
    sample = data[:20000].lower()
    return head.startswith(b"<") and (
        b"<table" in sample or b"<html" in head or b"<tr" in sample
    )


def _read_rows(filename: str, data: bytes) -> list[list]:
    """CSV/XLS/XLSX/HTML → 행 리스트(헤더 행은 자동 탐지).

    확장자보다 내용(매직바이트)을 우선한다. 국민은행 외화계좌 등은 확장자가
    .xls 여도 실제로는 HTML 표인 경우가 많아, 이를 자동 인식해 파싱한다.
    """
    name = (filename or "").lower()

    # 1) HTML 표를 엑셀 확장자로 위장한 경우(국민은행 외화계좌 조회 등)
    if _looks_html(data):
        return _read_html_table(data)

    # 2) 실제 xlsx(zip 컨테이너: PK..)
    if data[:4] == b"PK\x03\x04" or (name.endswith(".xlsx") and not name.endswith(".csv")):
        from openpyxl import load_workbook

        wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        ws = wb.active
        return [list(row) for row in ws.iter_rows(values_only=True)]

    # 3) 진짜 레거시 .xls(OLE2/BIFF: D0CF11E0..) — xlrd
    if data[:8] == b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" or (
        name.endswith(".xls") and not _looks_html(data)
    ):
        import xlrd

        try:
            book = xlrd.open_workbook(file_contents=data)
        except Exception as exc:  # noqa: BLE001
            # .xls 로 위장했지만 HTML/CSV 인 경우 폴백
            if b"<" in data[:512]:
                return _read_html_table(data)
            text = _decode_best(data)
            if "," in text[:2000] or "\t" in text[:2000]:
                return [r for r in csv.reader(io.StringIO(text))]
            raise ValueError(f"엑셀(.xls) 파일을 읽을 수 없습니다: {exc}")
        sh = book.sheet_by_index(0)
        out: list[list] = []
        for i in range(sh.nrows):
            row = []
            for j in range(sh.ncols):
                c = sh.cell(i, j)
                if c.ctype == 3:  # 날짜 셀(직렬값) → datetime
                    try:
                        row.append(xlrd.xldate_as_datetime(c.value, book.datemode))
                        continue
                    except Exception:  # noqa: BLE001
                        pass
                row.append(c.value)
            out.append(row)
        return out

    # 4) CSV/TXT 및 기타 텍스트
    text = _decode_best(data)
    return [r for r in csv.reader(io.StringIO(text))]


def _scan_header(row: list) -> dict[str, int]:
    """한 행에서 컬럼→인덱스 매핑(첫 매칭 우선)."""
    cols: dict[str, int] = {}
    for idx, h in enumerate(row):
        field = _match_col(str(h) if h is not None else "")
        if field and field not in cols:
            cols[field] = idx
    return cols


def _find_header(rows: list[list]) -> tuple[int, dict[str, int]]:
    """헤더 행 자동 탐지(은행 엑셀은 상단 안내행이 있을 수 있음).

    상위 25행 중 '일자' + (입금/출금/금액) 열을 모두 가진 첫 행을 헤더로 본다.
    """
    for i, row in enumerate(rows[:25]):
        cols = _scan_header(row)
        if "date" in cols and ("in_amt" in cols or "out_amt" in cols or "amount" in cols):
            return i, cols
    return -1, {}


def _norm(s) -> str:
    return str(s if s is not None else "").strip().replace(" ", "").replace("\n", "").lower()


def _find_header_by_format(rows: list[list], fmt: BankFormat) -> tuple[int, dict[str, int]]:
    """등록된 은행 양식의 컬럼 헤더 텍스트로 헤더 행/매핑을 찾는다."""
    field_texts = {
        "date": fmt.col_date,
        "in_amt": fmt.col_in,
        "out_amt": fmt.col_out,
        "amount": fmt.col_amount,
        "direction": fmt.col_direction,
        "counterparty": fmt.col_counterparty,
        "memo": fmt.col_memo,
        "currency": fmt.col_currency,
    }
    date_txt = _norm(fmt.col_date)
    for i, row in enumerate(rows[:25]):
        normed = [_norm(c) for c in row]
        if date_txt and not any(date_txt in cellv for cellv in normed):
            continue
        cols: dict[str, int] = {}
        for field, txt in field_texts.items():
            t = _norm(txt)
            if not t:
                continue
            for idx, cellv in enumerate(normed):
                if t in cellv and field not in cols:
                    cols[field] = idx
                    break
        if "date" in cols and ("in_amt" in cols or "out_amt" in cols or "amount" in cols):
            return i, cols
    return -1, {}


@router.post("/import")
async def import_fund(
    company_id: int = Form(...),
    bank_format_id: int | None = Form(None),
    account_id: int | None = Form(None),
    dedupe_mode: str = Form("full"),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> dict:
    """통장내역 엑셀/CSV 업로드 → 입출금 일괄 등록.

    account_id 지정 시 해당 계좌로 태깅되고, 계좌의 통화·연결된 은행양식(컬럼 매핑)을 사용한다.
    bank_format_id 지정 시 해당 은행 양식의 컬럼 매핑·기본통화 사용, 미지정 시 자동 인식.
    dedupe_mode: 'full'(일자·통화·구분·금액·거래처·메모) | 'loose'(일자·통화·구분·금액만).
    """
    await assert_company_access(user, company_id, db)
    account = await db.get(FundAccount, account_id) if account_id else None
    if account is not None and account.company_id != company_id:
        raise HTTPException(status_code=400, detail="계좌가 해당 업체 소속이 아닙니다.")
    # 계좌 지정 시: 계좌에 연결된 은행양식을 우선, 없으면 전달된 bank_format_id 사용
    fmt_id = (account.bank_format_id if account else None) or bank_format_id
    fmt = await db.get(BankFormat, fmt_id) if fmt_id else None
    # 통화 우선순위: 계좌 통화 > 은행양식 기본통화 > KRW (계좌가 통장 단위를 결정)
    if account is not None:
        default_currency = (account.currency or "KRW").upper()
    else:
        default_currency = (fmt.default_currency if fmt else "KRW") or "KRW"
    loose = dedupe_mode == "loose"

    def _dup_key(d, cur, direction, amount, cp, desc):
        if loose:
            return (d, cur, direction, amount)
        return (d, cur, direction, amount, (cp or "").strip(), (desc or "").strip())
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

    if fmt is not None:
        header_idx, colmap = _find_header_by_format(rows, fmt)
        if header_idx < 0:  # 양식 매칭 실패 시 자동 인식 폴백
            header_idx, colmap = _find_header(rows)
    else:
        header_idx, colmap = _find_header(rows)
    if header_idx < 0:
        raise HTTPException(
            status_code=400,
            detail="헤더(일자 + 입금/출금/금액) 열을 찾지 못했습니다. 은행 양식을 등록·선택하거나 거래내역 표가 포함됐는지 확인하세요.",
        )

    def cell(row, field):
        i = colmap.get(field)
        return row[i] if i is not None and i < len(row) else None

    # 중복 방지: 같은 계좌 내 동일 거래(일자·통화·구분·금액·거래처·메모)만 건너뜀.
    # 다른 계좌의 동일 금액 거래는 별개로 보존(계좌 단위 격리).
    # ORM 객체로 조회해 중복 시 시각(txn_time) 백필에 사용.
    existing_stmt = select(FundTransaction).where(FundTransaction.company_id == company_id)
    if account_id is not None:
        existing_stmt = existing_stmt.where(FundTransaction.account_id == account_id)
    else:
        existing_stmt = existing_stmt.where(FundTransaction.account_id.is_(None))
    existing = (await db.execute(existing_stmt)).scalars().all()
    existing_by_key: dict = {}
    for r in existing:
        k = _dup_key(r.txn_date, r.currency, r.direction, Decimal(r.amount), r.counterparty, r.description)
        existing_by_key.setdefault(k, r)
    seen = set(existing_by_key.keys())
    backfilled = 0
    cmap = await _counterparty_category_map(db, company_id)  # 거래처 기반 자동 분류
    valid_codes = set(await _currency_codes(db, company_id))  # 등록 통화

    created = 0
    skipped = 0
    duplicates = 0
    errors: list[str] = []
    for row in rows[header_idx + 1:]:
        date_cell = cell(row, "date")
        d = _to_date(date_cell)
        if d is None:
            skipped += 1
            continue
        t_time = _time_from(date_cell) or _time_from(cell(row, "time"))
        if (d.year, d.month) in closed:
            skipped += 1
            continue
        if account is not None:
            cur = default_currency  # 계좌 지정 시 계좌 통화로 고정
        else:
            cur_cell = cell(row, "currency")
            cur = str(cur_cell).strip().upper() if cur_cell else default_currency
            if cur not in valid_codes:
                cur = default_currency
        in_amt = _to_decimal(cell(row, "in_amt"))
        out_amt = _to_decimal(cell(row, "out_amt"))
        if in_amt > 0:
            direction, amount = "IN", in_amt
        elif out_amt > 0:
            direction, amount = "OUT", out_amt
        else:
            raw = _to_decimal(cell(row, "amount"))
            dtxt = str(cell(row, "direction") or "").strip()
            if raw < 0:
                direction, amount = "OUT", -raw
            elif "출" in dtxt or "지급" in dtxt or dtxt.upper() in ("OUT", "W", "D"):
                direction, amount = "OUT", abs(raw)
            else:  # 입금/양수 기본
                direction, amount = "IN", abs(raw)
        if amount <= 0:
            skipped += 1
            continue

        cp = str(cell(row, "counterparty")).strip()[:100] if cell(row, "counterparty") else None
        desc = str(cell(row, "memo")).strip() if cell(row, "memo") else None
        # 기존 DB에 동일 거래가 있으면 중복으로 제외(같은 파일 재업로드 방지).
        # 한 파일 내 값이 같은 별개 거래는 보존하기 위해 신규 등록분은 seen에 넣지 않는다.
        key = _dup_key(d, cur, direction, amount, cp, desc)
        if key in seen:
            duplicates += 1
            # 기존 행에 시각이 없고 이번 파일에 있으면 백필(순서 교정) — 새 행 생성 X
            ex = existing_by_key.get(key)
            if ex is not None and ex.txn_time is None and t_time is not None:
                ex.txn_time = t_time
                backfilled += 1
            continue

        db.add(
            FundTransaction(
                company_id=company_id,
                account_id=account_id,
                txn_date=d,
                txn_time=t_time,
                accrual_date=d,  # 귀속일 기본 = 입출금일
                currency=cur,
                direction=direction,
                amount=amount,
                category=(cmap.get((cp or "").strip()) if cp else None),
                counterparty=cp,
                description=desc,
                is_card_candidate=(direction == "OUT" and _is_card_cand(f"{cp or ''} {desc or ''}")),
                created_by=user.id,
            )
        )
        created += 1

    await db.commit()
    return {"created": created, "skipped": skipped, "duplicates": duplicates, "backfilled": backfilled, "errors": errors}


@router.delete("/{txn_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_fund(
    txn_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    """자금 입출금 삭제(소속 업체 권한 검사)."""
    txn = await db.get(FundTransaction, txn_id)
    if txn is None:
        raise HTTPException(status_code=404, detail="내역을 찾을 수 없습니다.")
    await assert_company_access(user, txn.company_id, db)
    await assert_period_open(db, txn.company_id, txn.txn_date.year, txn.txn_date.month)
    await db.delete(txn)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
