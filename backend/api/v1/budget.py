"""자금 운용안(예산 집행 계획) 엔드포인트 — 플랜/라인 CRUD + 엑셀 가져오기."""

import re
from datetime import date

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import assert_company_access, get_current_user, get_db, require_roles
from models import BudgetLine, BudgetPlan, FundCategory, FundTransaction, User
from schemas.budget import (
    BudgetLineCreate,
    BudgetLineRead,
    BudgetLineUpdate,
    BudgetPlanCreate,
    BudgetPlanRead,
    BudgetPlanUpdate,
)
from services.budget_import import parse_workbook

router = APIRouter()


def _plan_read(plan: BudgetPlan, lines: list[BudgetLine]) -> BudgetPlanRead:
    return BudgetPlanRead(
        id=plan.id,
        company_id=plan.company_id,
        name=plan.name,
        currency=plan.currency,
        fx_rate=plan.fx_rate,
        carryover=plan.carryover or 0,
        periods=plan.periods or [],
        category_order=plan.category_order or [],
        sort_order=plan.sort_order,
        lines=[BudgetLineRead.model_validate(x) for x in lines],
    )


@router.get("/fund-plan", response_model=list[BudgetPlanRead])
async def list_plans(
    company_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[BudgetPlanRead]:
    """업체의 자금 운용안 목록(각 라인 포함)."""
    await assert_company_access(user, company_id, db)
    plans = list(
        (
            await db.execute(
                select(BudgetPlan).where(BudgetPlan.company_id == company_id).order_by(BudgetPlan.sort_order, BudgetPlan.id)
            )
        ).scalars().all()
    )
    if not plans:
        return []
    ids = [p.id for p in plans]
    lines = list(
        (
            await db.execute(
                select(BudgetLine).where(BudgetLine.plan_id.in_(ids)).order_by(BudgetLine.sort_order, BudgetLine.id)
            )
        ).scalars().all()
    )
    by_plan: dict[int, list[BudgetLine]] = {i: [] for i in ids}
    for ln in lines:
        by_plan[ln.plan_id].append(ln)
    return [_plan_read(p, by_plan[p.id]) for p in plans]


def _ym(d: date) -> str:
    return f"{d.year}-{d.month:02d}"


def _month_range(start: str, end: str) -> list[str]:
    sy, sm = (int(x) for x in start.split("-"))
    ey, em = (int(x) for x in end.split("-"))
    out, y, m = [], sy, sm
    while (y, m) <= (ey, em):
        out.append(f"{y}-{m:02d}")
        m += 1
        if m > 12:
            m, y = 1, y + 1
    return out


# 거래처명에 섞여 들어오는 은행명 제거용(통장 임포트 원본에 "국민은행 홍길동" 식으로 섞여있는 경우 대비).
# 긴 이름을 먼저 매칭하도록 정렬해 정규식으로 한 번에 제거한다.
_BANK_NAMES = [
    "국민은행", "신한은행", "우리은행", "하나은행", "KEB하나은행", "NH농협은행", "농협은행", "농협",
    "IBK기업은행", "기업은행", "SC제일은행", "한국씨티은행", "씨티은행",
    "카카오뱅크", "케이뱅크", "토스뱅크",
    "부산은행", "경남은행", "iM뱅크", "대구은행", "광주은행", "전북은행", "제주은행",
    "KDB산업은행", "산업은행", "수협은행", "수협", "수출입은행",
    "새마을금고", "신협", "우체국예금", "우체국", "산림조합", "저축은행",
    "HSBC", "중국공상은행", "BOA", "뱅크오브아메리카",
]
_BANK_RE = re.compile("|".join(re.escape(b) for b in sorted(_BANK_NAMES, key=len, reverse=True)))
_JUNK_RE = re.compile(r"[()\[\]{}·\-_/]+")


def _clean_counterparty(raw: str | None) -> str:
    """거래처명에서 은행명·잔여 구분기호를 제거하고 다듬는다."""
    s = (raw or "").strip()
    if not s:
        return ""
    s = _BANK_RE.sub("", s)
    s = _JUNK_RE.sub(" ", s)
    return re.sub(r"\s+", " ", s).strip()


@router.get("/fund-plan/actuals")
async def actuals_plan(
    company_id: int,
    currency: str = "KRW",
    start: str | None = None,  # YYYY-MM
    end: str | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """자금일보 실거래를 대분류(group_name)×월로 집계한 '실적' 운용안(읽기전용)."""
    await assert_company_access(user, company_id, db)

    # 항목명 → 대분류 매핑
    cats = (
        await db.execute(
            select(FundCategory).where(
                (FundCategory.company_id == company_id) | (FundCategory.company_id.is_(None))
            )
        )
    ).scalars().all()
    grp = {c.name: (c.group_name or "기타") for c in cats}

    rows = list(
        (
            await db.execute(
                select(FundTransaction).where(
                    FundTransaction.company_id == company_id,
                    FundTransaction.currency == currency,
                )
            )
        ).scalars().all()
    )
    if not rows:
        return {"id": 0, "company_id": company_id, "name": "자금일보 실적", "currency": currency,
                "fx_rate": None, "carryover": "0", "periods": [], "category_order": [], "sort_order": -1, "lines": [],
                "readonly": True, "actual_through": None}

    txn_months = sorted({_ym(r.accrual_date or r.txn_date) for r in rows})
    cur_ym = _ym(date.today())
    # 2026년부터만 작성(그 이전은 이월로 합산)
    start_ym = start or max(txn_months[0], "2026-01")
    # 실제 데이터가 있는 마지막 달(이후는 예산 미리보기용 빈 달) — 명시적 end 지정 시엔 그 값을 실제 경계로 본다
    actual_through = end or max(txn_months[-1], cur_ym)
    # 연간 예산 미리보기를 위해 기본적으로 해당 연도 12월까지 열을 만든다
    end_ym = end or f"{actual_through[:4]}-12"
    if end_ym < start_ym:
        end_ym = start_ym
    periods = _month_range(start_ym, end_ym)
    pidx = {p: i for i, p in enumerate(periods)}
    n = len(periods)

    carryover = 0.0
    income = [0.0] * n
    exp: dict[tuple[str, str], list[float]] = {}
    exp_content: dict[tuple[str, str], list[str]] = {}
    for r in rows:
        ym = _ym(r.accrual_date or r.txn_date)
        amt = float(r.amount)
        signed = amt if r.direction == "IN" else -amt
        if ym < start_ym:
            carryover += signed
            continue
        if ym not in pidx:
            continue
        i = pidx[ym]
        if r.direction == "IN":
            income[i] += amt
        else:
            group = grp.get(r.category or "", "기타") if r.category else "기타"
            # 항목 = 자금일보 항목(중분류, 예: 급여) — 같은 항목의 거래처들은 한 줄로 합산
            item = r.category or "기타"
            key = (group, item)
            exp.setdefault(key, [0.0] * n)[i] += amt
            # 내용 = 해당 항목에 포함된 거래처명(은행명 제거) 목록
            cp_clean = _clean_counterparty(r.counterparty)
            if cp_clean:
                exp_content.setdefault(key, []).append(cp_clean)

    lines = []
    lid = 1
    if any(income):
        lines.append({"id": lid, "plan_id": 0, "kind": "INCOME", "category": "입금", "item": "입금", "content": None, "memo": None, "amounts": [round(x) for x in income], "sort_order": 0})
        lid += 1
    # 대분류 합계 큰 순 → 항목 합계 큰 순
    keys = sorted(exp.keys(), key=lambda k: (-sum(exp[k]),))
    grp_order: list[str] = []
    for g, _it in keys:
        if g not in grp_order:
            grp_order.append(g)
    if "기타" in grp_order:  # 기타는 항상 맨 아래
        grp_order.remove("기타")
        grp_order.append("기타")
    so = 1
    for g in grp_order:
        for (gg, it) in sorted([k for k in keys if k[0] == g], key=lambda k: -sum(exp[k])):
            names = list(dict.fromkeys(exp_content.get((gg, it), [])))  # 순서 보존 중복제거
            if not names:
                content_val = None
            elif len(names) <= 4:
                content_val = ", ".join(names)
            else:
                content_val = ", ".join(names[:4]) + f" 외 {len(names) - 4}명"
            lines.append({"id": lid, "plan_id": 0, "kind": "EXPENSE", "category": gg, "item": it, "content": content_val, "memo": None, "amounts": [round(x) for x in exp[(gg, it)]], "sort_order": so})
            lid += 1
            so += 1

    return {
        "id": 0, "company_id": company_id, "name": "자금일보 실적", "currency": currency,
        "fx_rate": None, "carryover": str(round(carryover)), "periods": periods,
        "category_order": grp_order, "sort_order": -1, "lines": lines, "readonly": True,
        "actual_through": actual_through,
    }


@router.post("/fund-plan", response_model=BudgetPlanRead, status_code=status.HTTP_201_CREATED)
async def create_plan(
    payload: BudgetPlanCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> BudgetPlanRead:
    await assert_company_access(user, payload.company_id, db)
    plan = BudgetPlan(**payload.model_dump(), created_by=user.id)
    db.add(plan)
    await db.commit()
    await db.refresh(plan)
    return _plan_read(plan, [])


@router.post("/fund-plan/import")
async def import_plans(
    company_id: int = Form(...),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> dict:
    """duco 형식 엑셀을 파싱해 플랜·라인 생성."""
    await assert_company_access(user, company_id, db)
    name = (file.filename or "").lower()
    if not name.endswith((".xlsx", ".xls")):
        raise HTTPException(status_code=400, detail="엑셀(xlsx) 파일만 업로드할 수 있습니다.")
    data = await file.read()
    try:
        parsed = parse_workbook(data)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=f"엑셀 파싱 실패: {exc}")
    if not parsed:
        raise HTTPException(status_code=400, detail="자금 운용안 시트를 인식하지 못했습니다.")

    created = 0
    for i, p in enumerate(parsed):
        plan = BudgetPlan(
            company_id=company_id,
            name=p["name"][:100],
            currency=p["currency"],
            fx_rate=p["fx_rate"],
            carryover=p["carryover"],
            periods=p["periods"],
            sort_order=i,
            created_by=user.id,
        )
        db.add(plan)
        await db.flush()  # plan.id
        for ln in p["lines"]:
            db.add(BudgetLine(
                plan_id=plan.id,
                kind=ln["kind"],
                category=(ln["category"] or "")[:50] or None,
                item=(ln["item"] or "")[:200] or None,
                content=(ln.get("content") or "")[:300] or None,
                memo=(ln["memo"] or "")[:300] or None,
                amounts=ln["amounts"],
                sort_order=ln["sort_order"],
            ))
        created += 1
    await db.commit()
    return {"plans": created}


@router.put("/fund-plan/lines/{line_id}", response_model=BudgetLineRead)
async def update_line(
    line_id: int,
    payload: BudgetLineUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> BudgetLine:
    line = await db.get(BudgetLine, line_id)
    if line is None:
        raise HTTPException(status_code=404, detail="라인을 찾을 수 없습니다.")
    plan = await db.get(BudgetPlan, line.plan_id)
    await assert_company_access(user, plan.company_id, db)
    for f, v in payload.model_dump(exclude_unset=True).items():
        setattr(line, f, v)
    await db.commit()
    await db.refresh(line)
    return line


@router.delete("/fund-plan/lines/{line_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_line(
    line_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    line = await db.get(BudgetLine, line_id)
    if line is None:
        raise HTTPException(status_code=404, detail="라인을 찾을 수 없습니다.")
    plan = await db.get(BudgetPlan, line.plan_id)
    await assert_company_access(user, plan.company_id, db)
    await db.delete(line)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/fund-plan/{plan_id}/lines", response_model=BudgetLineRead, status_code=status.HTTP_201_CREATED)
async def create_line(
    plan_id: int,
    payload: BudgetLineCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> BudgetLine:
    plan = await db.get(BudgetPlan, plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="플랜을 찾을 수 없습니다.")
    await assert_company_access(user, plan.company_id, db)
    line = BudgetLine(plan_id=plan_id, **payload.model_dump())
    db.add(line)
    await db.commit()
    await db.refresh(line)
    return line


@router.put("/fund-plan/{plan_id}", response_model=BudgetPlanRead)
async def update_plan(
    plan_id: int,
    payload: BudgetPlanUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> BudgetPlanRead:
    plan = await db.get(BudgetPlan, plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="플랜을 찾을 수 없습니다.")
    await assert_company_access(user, plan.company_id, db)
    for f, v in payload.model_dump(exclude_unset=True).items():
        setattr(plan, f, v)
    await db.commit()
    await db.refresh(plan)
    lines = list((await db.execute(select(BudgetLine).where(BudgetLine.plan_id == plan_id).order_by(BudgetLine.sort_order, BudgetLine.id))).scalars().all())
    return _plan_read(plan, lines)


@router.delete("/fund-plan/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_plan(
    plan_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    plan = await db.get(BudgetPlan, plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="플랜을 찾을 수 없습니다.")
    await assert_company_access(user, plan.company_id, db)
    for ln in (await db.execute(select(BudgetLine).where(BudgetLine.plan_id == plan_id))).scalars().all():
        await db.delete(ln)
    await db.delete(plan)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
