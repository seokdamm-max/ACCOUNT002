"""급여 처리 엔드포인트 (계산·승인·집계)."""

import io
import os
import uuid
from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings

from api.deps import (
    assert_company_access,
    assert_period_open,
    get_current_user,
    get_db,
    require_roles,
    scoped_company_ids,
)
from core.bookkeeping.journal import create_payroll_journal_entry
from core.payroll.calculator import MEAL_NONTAX_LIMIT, calculate_gross_pay, calculate_payroll
from core.payroll.year_end import settle
from core.tax.withholding import calculate_business_income_withholding
from models import (
    Company,
    Employee,
    Freelancer,
    PayrollInsuranceNotice,
    PayrollRecord,
    ServicePayment,
    SimpleTaxBracket,
    SimpleTaxMeta,
    User,
)
from models.payroll_insurance_notice import INSURANCE_TYPES
from services import insurance_edi
from services.simple_tax import lookup_income_tax, parse_simple_tax_xlsx
from services.payroll_ledger import (
    COLUMNS as LEDGER_COLUMNS,
    build_payroll_ledger_xlsx,
    ledger_rows,
    totals as ledger_totals,
)
from schemas.payroll import (
    InsuranceNoticeRead,
    InsuranceNoticeRow,
    InsuranceNoticeRowsUpdate,
    InsuranceSummary,
    PayrollApproveResult,
    PayrollCalcSummary,
    PayrollManualUpdate,
    PayrollPeriodRequest,
    PayrollRead,
    WithholdingFilingSheet,
    WithholdingItem,
    WithholdingSummary,
    YearEndLine,
    YearEndReport,
)

router = APIRouter()

# 직원에서 그대로 가져올 지급항목
_EMP_PAY_FIELDS = ("base_salary", "meal_allowance", "transport_allowance", "other_allowance")


async def _get_company_or_404(db: AsyncSession, company_id: int) -> Company:
    company = await db.get(Company, company_id)
    if company is None:
        raise HTTPException(status_code=404, detail="사업체를 찾을 수 없습니다.")
    return company


async def _period_records(
    db: AsyncSession, company_id: int, year: int, month: int
) -> list[PayrollRecord]:
    stmt = select(PayrollRecord).where(
        PayrollRecord.company_id == company_id,
        PayrollRecord.pay_year == year,
        PayrollRecord.pay_month == month,
    )
    return list((await db.execute(stmt)).scalars().all())


@router.get("", response_model=list[PayrollRead])
async def list_payroll(
    company_id: int | None = None,
    year: int | None = None,
    month: int | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[PayrollRecord]:
    """급여 목록(권한 있는 업체로 제한)."""
    stmt = select(PayrollRecord).order_by(PayrollRecord.id)
    ids = await scoped_company_ids(user, db, company_id)
    if ids is not None:
        if not ids:
            return []
        stmt = stmt.where(PayrollRecord.company_id.in_(ids))
    if year is not None:
        stmt = stmt.where(PayrollRecord.pay_year == year)
    if month is not None:
        stmt = stmt.where(PayrollRecord.pay_month == month)
    return list((await db.execute(stmt)).scalars().all())


@router.get("/ledger")
async def payroll_ledger(
    company_id: int,
    year: int,
    month: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """급여대장(화면/인쇄용 JSON) — 사번 순 행 + 합계."""
    company = await assert_company_access(user, company_id, db)
    rows = await ledger_rows(db, company_id, year, month)
    return {
        "company_name": company.name,
        "year": year,
        "month": month,
        "columns": [{"key": k, "label": label, "num": num} for k, label, num in LEDGER_COLUMNS],
        "lines": rows,
        "totals": ledger_totals(rows),
    }


@router.get("/ledger.xlsx")
async def payroll_ledger_xlsx(
    company_id: int,
    year: int,
    month: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """급여대장 엑셀 다운로드."""
    company = await assert_company_access(user, company_id, db)
    rows = await ledger_rows(db, company_id, year, month)
    data = build_payroll_ledger_xlsx(company.name, year, month, rows)
    fname = f"payroll_ledger_{year}{month:02d}.xlsx"
    return StreamingResponse(
        io.BytesIO(data),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


async def _load_simple_tax(db: AsyncSession):
    """적재된 간이세액표(구간 리스트 + 10,000천원 base) 로드. 없으면 ([], None)."""
    meta = (await db.execute(select(SimpleTaxMeta).order_by(SimpleTaxMeta.id.desc()))).scalars().first()
    if meta is None:
        return [], None
    rows = (
        await db.execute(select(SimpleTaxBracket).order_by(SimpleTaxBracket.salary_min))
    ).scalars().all()
    brackets = [(r.salary_min, r.salary_max, r.taxes) for r in rows]
    return brackets, meta.base_10m


@router.get("/simple-tax-table")
async def simple_tax_status(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """현재 적재된 간이세액표 상태(버전·구간수·업로드일). 없으면 loaded=False."""
    meta = (await db.execute(select(SimpleTaxMeta).order_by(SimpleTaxMeta.id.desc()))).scalars().first()
    if meta is None:
        return {"loaded": False}
    return {
        "loaded": True,
        "version": meta.version,
        "row_count": meta.row_count,
        "uploaded_at": meta.created_at,
    }


@router.post("/simple-tax-table")
async def upload_simple_tax_table(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> dict:
    """근로소득 간이세액표 xlsx 업로드 → 파싱·교체 적재."""
    name = (file.filename or "").lower()
    if not name.endswith((".xlsx", ".xls")):
        raise HTTPException(status_code=400, detail="엑셀(xlsx) 파일만 업로드할 수 있습니다.")
    data = await file.read()
    try:
        parsed = parse_simple_tax_xlsx(data)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=f"간이세액표 파싱 실패: {exc}")

    # 버전: 파일명에서 날짜(YYYY.MM.DD) 추출, 없으면 파일명
    import re

    m = re.search(r"(\d{4}[.\-]\d{2}[.\-]\d{2})", file.filename or "")
    version = m.group(1) if m else (file.filename or "uploaded")

    # 기존 데이터 교체
    await db.execute(delete(SimpleTaxBracket))
    await db.execute(delete(SimpleTaxMeta))
    for smin, smax, taxes in parsed["brackets"]:
        db.add(SimpleTaxBracket(salary_min=smin, salary_max=smax, taxes=taxes))
    db.add(
        SimpleTaxMeta(
            version=version,
            row_count=parsed["row_count"],
            base_10m=parsed["base_10m"],
            uploaded_by=user.id,
        )
    )
    await db.commit()
    return {"loaded": True, "version": version, "row_count": parsed["row_count"]}


@router.post("/calculate", response_model=PayrollCalcSummary)
async def calculate_period_payroll(
    payload: PayrollPeriodRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> PayrollCalcSummary:
    """회사 활성 직원 전체의 월 급여를 계산하여 DRAFT 로 저장(upsert)."""
    company = await assert_company_access(user, payload.company_id, db)
    await assert_period_open(db, payload.company_id, payload.year, payload.month)

    employees = list(
        (
            await db.execute(
                select(Employee).where(
                    Employee.company_id == company.id, Employee.is_active.is_(True)
                )
            )
        )
        .scalars()
        .all()
    )

    existing = {
        r.employee_id: r
        for r in await _period_records(db, company.id, payload.year, payload.month)
    }

    # 간이세액표 적재돼 있으면 소득세는 표에서 조회(없으면 근사식 폴백)
    brackets, base_10m = await _load_simple_tax(db)

    calculated = updated = skipped = 0
    for emp in employees:
        emp_dict = {
            "base_salary": float(emp.base_salary),
            "meal_allowance": float(emp.meal_allowance or 0),
            "transport_allowance": float(emp.transport_allowance or 0),
            "other_allowance": float(emp.other_allowance or 0),
            "dependents": emp.dependents or 1,
        }
        override = None
        if brackets:
            gross = calculate_gross_pay(
                base_salary=emp_dict["base_salary"],
                meal_allowance=emp_dict["meal_allowance"],
                transport_allowance=emp_dict["transport_allowance"],
                other_allowance=emp_dict["other_allowance"],
            )
            taxable = gross - min(emp_dict["meal_allowance"], MEAL_NONTAX_LIMIT)
            override = lookup_income_tax(brackets, base_10m, taxable, emp_dict["dependents"])
        calc = calculate_payroll(emp_dict, company.industry_type, income_tax_override=override)
        values = {f: getattr(emp, f) for f in _EMP_PAY_FIELDS} | calc

        rec = existing.get(emp.id)
        if rec is None:
            db.add(
                PayrollRecord(
                    company_id=company.id,
                    employee_id=emp.id,
                    pay_year=payload.year,
                    pay_month=payload.month,
                    status="DRAFT",
                    **values,
                )
            )
            calculated += 1
        elif rec.status == "DRAFT" and not rec.is_manual:
            for k, v in values.items():
                setattr(rec, k, v)
            updated += 1
        else:
            skipped += 1  # APPROVED/PAID 또는 수동수정(is_manual) 보존

    await db.commit()

    records = await _period_records(db, company.id, payload.year, payload.month)
    return PayrollCalcSummary(
        company_id=company.id,
        year=payload.year,
        month=payload.month,
        calculated=calculated,
        updated=updated,
        skipped=skipped,
        records=records,
    )


_PAY_KEYS = ("base_salary", "meal_allowance", "transport_allowance", "other_allowance", "overtime_pay", "bonus")
_DED_KEYS = ("income_tax", "local_income_tax", "national_pension_ee", "health_insurance_ee", "ltc_insurance_ee", "employment_ins_ee")


@router.put("/{record_id}", response_model=PayrollRead)
async def update_payroll_manual(
    record_id: int,
    payload: PayrollManualUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> PayrollRecord:
    """급여명세서 수동 수정 — 지급·공제 항목을 직접 보정하고 합계를 재계산한다.

    수정 시 is_manual=True 로 표시되어 '급여 계산'을 다시 실행해도 덮어쓰지 않는다.
    승인/지급(APPROVED/PAID) 또는 마감된 월은 수정할 수 없다.
    """
    rec = await db.get(PayrollRecord, record_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="급여 내역을 찾을 수 없습니다.")
    await assert_company_access(user, rec.company_id, db)
    if rec.status != "DRAFT":
        raise HTTPException(status_code=400, detail="승인·지급된 급여는 수정할 수 없습니다.")
    await assert_period_open(db, rec.company_id, rec.pay_year, rec.pay_month)

    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(rec, k, v)

    # 합계 재계산: 총지급 = 지급항목 합, 공제계 = 공제항목 합, 실수령 = 총지급 - 공제계
    rec.gross_pay = sum(Decimal(str(getattr(rec, k) or 0)) for k in _PAY_KEYS)
    rec.total_deduction = sum(Decimal(str(getattr(rec, k) or 0)) for k in _DED_KEYS)
    rec.net_pay = rec.gross_pay - rec.total_deduction
    rec.is_manual = True

    await db.commit()
    await db.refresh(rec)
    return rec


@router.post("/approve", response_model=PayrollApproveResult)
async def approve_period_payroll(
    payload: PayrollPeriodRequest,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_roles("ADMIN")),
) -> PayrollApproveResult:
    """기간 급여를 승인(DRAFT→APPROVED)하고 전표를 자동 생성한다."""
    company = await _get_company_or_404(db, payload.company_id)
    await assert_period_open(db, company.id, payload.year, payload.month)
    records = await _period_records(db, company.id, payload.year, payload.month)
    drafts = [r for r in records if r.status == "DRAFT"]
    if not drafts:
        raise HTTPException(
            status_code=400, detail="승인할 DRAFT 급여가 없습니다. 먼저 계산하세요."
        )

    for r in drafts:
        r.status = "APPROVED"
        r.approved_by = admin.id

    entry = await create_payroll_journal_entry(
        db, company, payload.year, payload.month, drafts
    )
    await db.commit()
    await db.refresh(entry)

    return PayrollApproveResult(
        company_id=company.id,
        year=payload.year,
        month=payload.month,
        approved_count=len(drafts),
        journal_entry_id=entry.id,
    )


@router.get("/withholding-tax", response_model=WithholdingSummary)
async def withholding_tax_summary(
    company_id: int,
    year: int,
    month: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> WithholdingSummary:
    """근로소득 원천세 집계(소득세 + 지방소득세)."""
    await assert_company_access(user, company_id, db)
    records = await _period_records(db, company_id, year, month)
    income_tax = sum((r.income_tax for r in records), Decimal(0))
    local = sum((r.local_income_tax for r in records), Decimal(0))
    return WithholdingSummary(
        company_id=company_id,
        year=year,
        month=month,
        employee_count=len(records),
        income_tax=income_tax,
        local_income_tax=local,
        total=income_tax + local,
    )


@router.get("/filing-sheet", response_model=WithholdingFilingSheet)
async def withholding_filing_sheet(
    company_id: int,
    year: int,
    month: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> WithholdingFilingSheet:
    """원천세 신고서 + 지급명세서(근로소득 + 사업소득 3.3%).

    근로소득은 급여 레코드, 사업소득은 프리랜서 지급 내역에서 집계한다.
    신고·납부 기한은 다음 달 10일.
    """
    company = await _get_company_or_404(db, company_id)
    await assert_company_access(user, company_id, db)

    # 근로소득
    records = await _period_records(db, company_id, year, month)
    emp_rows = (
        await db.execute(select(Employee).where(Employee.company_id == company_id))
    ).scalars().all()
    emp_map = {e.id: e for e in emp_rows}
    earned_items: list[WithholdingItem] = []
    for r in records:
        e = emp_map.get(r.employee_id)
        earned_items.append(
            WithholdingItem(
                person_id=r.employee_id,
                name=e.name if e else f"사번 {r.employee_id}",
                code=e.emp_no if e else None,
                gross=Decimal(r.gross_pay),
                income_tax=Decimal(r.income_tax),
                local_income_tax=Decimal(r.local_income_tax),
                total=Decimal(r.income_tax) + Decimal(r.local_income_tax),
            )
        )
    earned_gross = sum((i.gross for i in earned_items), Decimal(0))
    earned_income_tax = sum((i.income_tax for i in earned_items), Decimal(0))
    earned_local_tax = sum((i.local_income_tax for i in earned_items), Decimal(0))

    # 사업소득(3.3%)
    pay_rows = (
        await db.execute(
            select(ServicePayment).where(
                ServicePayment.company_id == company_id,
                ServicePayment.payment_year == year,
                ServicePayment.payment_month == month,
            )
        )
    ).scalars().all()
    fl_rows = (
        await db.execute(select(Freelancer).where(Freelancer.company_id == company_id))
    ).scalars().all()
    fl_map = {f.id: f for f in fl_rows}
    business_items: list[WithholdingItem] = []
    for p in pay_rows:
        wh = calculate_business_income_withholding(float(p.gross_amount))
        f = fl_map.get(p.freelancer_id)
        inc = Decimal(str(wh["income_tax"]))
        loc = Decimal(str(wh["local_income_tax"]))
        business_items.append(
            WithholdingItem(
                person_id=p.freelancer_id,
                name=f.name if f else f"프리랜서 {p.freelancer_id}",
                code=p.project_name,
                gross=Decimal(p.gross_amount),
                income_tax=inc,
                local_income_tax=loc,
                total=inc + loc,
            )
        )
    business_gross = sum((i.gross for i in business_items), Decimal(0))
    business_income_tax = sum((i.income_tax for i in business_items), Decimal(0))
    business_local_tax = sum((i.local_income_tax for i in business_items), Decimal(0))

    total_income_tax = earned_income_tax + business_income_tax
    total_local_tax = earned_local_tax + business_local_tax
    due = date(year + 1, 1, 10) if month == 12 else date(year, month + 1, 10)

    return WithholdingFilingSheet(
        company_id=company_id,
        company_name=company.name,
        biz_reg_no=company.biz_reg_no,
        year=year,
        month=month,
        due_date=due,
        earned_count=len(earned_items),
        earned_gross=earned_gross,
        earned_income_tax=earned_income_tax,
        earned_local_tax=earned_local_tax,
        earned_items=earned_items,
        business_count=len(business_items),
        business_gross=business_gross,
        business_income_tax=business_income_tax,
        business_local_tax=business_local_tax,
        business_items=business_items,
        total_income_tax=total_income_tax,
        total_local_tax=total_local_tax,
        grand_total=total_income_tax + total_local_tax,
    )


@router.get("/year-end", response_model=YearEndReport)
async def year_end_settlement(
    company_id: int,
    year: int,
    employee_id: int | None = None,
    extra_income_deduction: float = 0,
    extra_tax_credit: float = 0,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> YearEndReport:
    """연말정산 간이 추계(근로소득). 연간 총급여·기납부세액 기준 결정세액·환급/추가납부.

    employee_id 지정 시 해당 직원만, 추가 소득/세액공제로 보정한 상세를 반환.
    """
    company = await assert_company_access(user, company_id, db)

    emp_stmt = select(Employee).where(
        Employee.company_id == company_id, Employee.is_active.is_(True)
    )
    if employee_id is not None:
        emp_stmt = emp_stmt.where(Employee.id == employee_id)
    employees = (await db.execute(emp_stmt.order_by(Employee.id))).scalars().all()

    payrolls = (
        await db.execute(
            select(PayrollRecord).where(
                PayrollRecord.company_id == company_id,
                PayrollRecord.pay_year == year,
            )
        )
    ).scalars().all()
    agg: dict[int, list[Decimal]] = {}
    for p in payrolls:
        a = agg.setdefault(p.employee_id, [Decimal(0), Decimal(0)])
        a[0] += Decimal(p.gross_pay)
        a[1] += Decimal(p.income_tax)

    lines: list[YearEndLine] = []
    t_dec = t_pre = t_bal = Decimal(0)
    for e in employees:
        gross, prepaid = agg.get(e.id, [Decimal(0), Decimal(0)])
        ei = extra_income_deduction if (employee_id is not None and e.id == employee_id) else 0
        et = extra_tax_credit if (employee_id is not None and e.id == employee_id) else 0
        s = settle(float(gross), e.dependents, float(prepaid), ei, et)
        lines.append(
            YearEndLine(
                employee_id=e.id,
                emp_no=e.emp_no,
                name=e.name,
                dependents=e.dependents,
                gross_annual=Decimal(s["gross_annual"]),
                earned_income_deduction=Decimal(s["earned_income_deduction"]),
                personal_deduction=Decimal(s["personal_deduction"]),
                extra_income_deduction=Decimal(s["extra_income_deduction"]),
                tax_base=Decimal(s["tax_base"]),
                computed_tax=Decimal(s["computed_tax"]),
                earned_tax_credit=Decimal(s["earned_tax_credit"]),
                extra_tax_credit=Decimal(s["extra_tax_credit"]),
                decided_tax=Decimal(s["decided_tax"]),
                prepaid_tax=Decimal(s["prepaid_tax"]),
                balance=Decimal(s["balance"]),
                is_refund=s["is_refund"],
            )
        )
        t_dec += Decimal(s["decided_tax"])
        t_pre += Decimal(s["prepaid_tax"])
        t_bal += Decimal(s["balance"])

    return YearEndReport(
        company_id=company_id,
        company_name=company.name,
        year=year,
        lines=lines,
        total_decided=t_dec,
        total_prepaid=t_pre,
        total_balance=t_bal,
    )


@router.get("/insurance-summary", response_model=InsuranceSummary)
async def insurance_summary(
    company_id: int,
    year: int,
    month: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> InsuranceSummary:
    """4대보험 납부액 집계(직원 + 사업주 부담)."""
    await assert_company_access(user, company_id, db)
    records = await _period_records(db, company_id, year, month)

    def s(field: str) -> Decimal:
        return sum((getattr(r, field) for r in records), Decimal(0))

    np = s("national_pension_ee") + s("national_pension_er")
    health = s("health_insurance_ee") + s("health_insurance_er")
    ltc = s("ltc_insurance_ee") + s("ltc_insurance_er")
    emp = s("employment_ins_ee") + s("employment_ins_er")
    accident = s("accident_ins_er")
    ee_total = (
        s("national_pension_ee")
        + s("health_insurance_ee")
        + s("ltc_insurance_ee")
        + s("employment_ins_ee")
    )
    er_total = (
        s("national_pension_er")
        + s("health_insurance_er")
        + s("ltc_insurance_er")
        + s("employment_ins_er")
        + accident
    )
    return InsuranceSummary(
        company_id=company_id,
        year=year,
        month=month,
        employee_count=len(records),
        national_pension=np,
        health_insurance=health,
        ltc_insurance=ltc,
        employment_ins=emp,
        accident_ins=accident,
        employee_total=ee_total,
        employer_total=er_total,
        grand_total=ee_total + er_total,
    )


# ==================== 4대보험 통지서(EDI) 첨부·자동반영 ====================

_INS_LABEL = {"NP": "국민연금", "HI": "건강보험", "EI": "고용보험", "AI": "산재보험"}
_INS_EXT = {".xlsx", ".xls", ".csv"}


def _notice_dir(company_id: int, year: int, month: int) -> str:
    return os.path.join(settings.UPLOAD_DIR, "insurance", str(company_id), f"{year}{month:02d}")


async def _match_rows(db: AsyncSession, company_id: int, rows: list[dict]) -> tuple[list[dict], int]:
    """파싱 행의 성명을 회사 직원과 매칭해 employee_id/matched 를 채운다."""
    emps = (
        await db.execute(select(Employee).where(Employee.company_id == company_id))
    ).scalars().all()
    by_name: dict[str, list[Employee]] = {}
    for e in emps:
        by_name.setdefault((e.name or "").strip(), []).append(e)
    matched = 0
    for r in rows:
        cands = by_name.get(str(r.get("name", "")).strip(), [])
        emp = cands[0] if cands else None
        r["employee_id"] = emp.id if emp else None
        r["matched"] = emp is not None
        if emp:
            matched += 1
    return rows, matched


def _to_notice_read(n: PayrollInsuranceNotice) -> InsuranceNoticeRead:
    return InsuranceNoticeRead(
        id=n.id, company_id=n.company_id, pay_year=n.pay_year, pay_month=n.pay_month,
        insurance_type=n.insurance_type, orig_name=n.orig_name, size=n.size or 0,
        matched_count=n.matched_count or 0, total_count=n.total_count or 0,
        applied=n.applied, parsed=[InsuranceNoticeRow(**r) for r in (n.parsed or [])],
        created_at=n.created_at,
    )


@router.get("/insurance-notices", response_model=list[InsuranceNoticeRead])
async def list_insurance_notices(
    company_id: int,
    year: int,
    month: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[InsuranceNoticeRead]:
    """해당 회사·연월의 4대보험 통지서 목록."""
    await assert_company_access(user, company_id, db)
    rows = (
        await db.execute(
            select(PayrollInsuranceNotice).where(
                PayrollInsuranceNotice.company_id == company_id,
                PayrollInsuranceNotice.pay_year == year,
                PayrollInsuranceNotice.pay_month == month,
            ).order_by(PayrollInsuranceNotice.insurance_type)
        )
    ).scalars().all()
    return [_to_notice_read(n) for n in rows]


@router.post("/insurance-notices", response_model=InsuranceNoticeRead, status_code=status.HTTP_201_CREATED)
async def upload_insurance_notice(
    company_id: int = Form(...),
    year: int = Form(...),
    month: int = Form(...),
    insurance_type: str = Form(...),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> InsuranceNoticeRead:
    """4대보험 통지서(EDI 엑셀) 업로드 -> 직원별 보험료 파싱·매칭(같은 종류는 교체)."""
    await assert_company_access(user, company_id, db)
    itype = insurance_type.upper()
    if itype not in INSURANCE_TYPES:
        raise HTTPException(status_code=400, detail="보험종류는 NP|HI|EI|AI 중 하나여야 합니다.")
    ext = os.path.splitext(file.filename or "")[1].lower()[:10]
    if ext not in _INS_EXT:
        raise HTTPException(status_code=400, detail="EDI 엑셀(xlsx·xls·csv)만 업로드할 수 있습니다.")
    data = await file.read()
    if len(data) > settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"{settings.MAX_UPLOAD_SIZE_MB}MB 이하만 가능합니다.")

    parsed = insurance_edi.parse_notice(itype, file.filename or "", data)
    rows, matched = await _match_rows(db, company_id, parsed["rows"])

    existing = (
        await db.execute(
            select(PayrollInsuranceNotice).where(
                PayrollInsuranceNotice.company_id == company_id,
                PayrollInsuranceNotice.pay_year == year,
                PayrollInsuranceNotice.pay_month == month,
                PayrollInsuranceNotice.insurance_type == itype,
            )
        )
    ).scalars().all()
    ndir = _notice_dir(company_id, year, month)
    for old in existing:
        p = os.path.join(ndir, old.stored_name)
        if os.path.isfile(p):
            os.remove(p)
        await db.delete(old)

    os.makedirs(ndir, exist_ok=True)
    stored = f"{uuid.uuid4().hex}{ext}"
    with open(os.path.join(ndir, stored), "wb") as f:
        f.write(data)

    notice = PayrollInsuranceNotice(
        company_id=company_id, pay_year=year, pay_month=month, insurance_type=itype,
        orig_name=(file.filename or stored)[:255], stored_name=stored,
        mime=file.content_type, size=len(data),
        parsed=rows, matched_count=matched, total_count=parsed["total_count"],
        applied=False, uploaded_by=user.id,
    )
    db.add(notice)
    await db.commit()
    await db.refresh(notice)
    return _to_notice_read(notice)


@router.get("/insurance-notices/{notice_id}/file")
async def download_insurance_notice(
    notice_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> FileResponse:
    """통지서 원본 다운로드."""
    n = await db.get(PayrollInsuranceNotice, notice_id)
    if n is None:
        raise HTTPException(status_code=404, detail="통지서를 찾을 수 없습니다.")
    await assert_company_access(user, n.company_id, db)
    path = os.path.join(_notice_dir(n.company_id, n.pay_year, n.pay_month), n.stored_name)
    if not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="파일이 존재하지 않습니다.")
    return FileResponse(path, filename=n.orig_name, media_type=n.mime or "application/octet-stream")


@router.put("/insurance-notices/{notice_id}", response_model=InsuranceNoticeRead)
async def update_insurance_notice_rows(
    notice_id: int,
    payload: InsuranceNoticeRowsUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> InsuranceNoticeRead:
    """미리보기 행 보정(직원 매칭/금액 수정)."""
    n = await db.get(PayrollInsuranceNotice, notice_id)
    if n is None:
        raise HTTPException(status_code=404, detail="통지서를 찾을 수 없습니다.")
    await assert_company_access(user, n.company_id, db)
    rows = [r.model_dump() for r in payload.rows]
    rows, matched = await _match_rows(db, n.company_id, rows)
    n.parsed = rows
    n.matched_count = matched
    n.total_count = len(rows)
    n.applied = False
    await db.commit()
    await db.refresh(n)
    return _to_notice_read(n)


def _recompute(rec: PayrollRecord) -> None:
    """공제 합계·실지급액 재계산."""
    ded = (
        Decimal(rec.income_tax or 0) + Decimal(rec.local_income_tax or 0)
        + Decimal(rec.national_pension_ee or 0) + Decimal(rec.health_insurance_ee or 0)
        + Decimal(rec.ltc_insurance_ee or 0) + Decimal(rec.employment_ins_ee or 0)
    )
    rec.total_deduction = ded
    rec.net_pay = Decimal(rec.gross_pay or 0) - ded


@router.post("/insurance-notices/{notice_id}/apply")
async def apply_insurance_notice(
    notice_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> dict:
    """통지서의 직원별 보험료를 급여대장(payroll_records)에 반영."""
    n = await db.get(PayrollInsuranceNotice, notice_id)
    if n is None:
        raise HTTPException(status_code=404, detail="통지서를 찾을 수 없습니다.")
    await assert_company_access(user, n.company_id, db)
    await assert_period_open(db, n.company_id, n.pay_year, n.pay_month)

    applied = skipped = 0
    missing: list[str] = []
    for r in (n.parsed or []):
        emp_id = r.get("employee_id")
        if not emp_id:
            skipped += 1
            missing.append(f"{r.get('name', '?')}(미매칭)")
            continue
        rec = (
            await db.execute(
                select(PayrollRecord).where(
                    PayrollRecord.company_id == n.company_id,
                    PayrollRecord.employee_id == emp_id,
                    PayrollRecord.pay_year == n.pay_year,
                    PayrollRecord.pay_month == n.pay_month,
                )
            )
        ).scalars().first()
        if rec is None:
            skipped += 1
            missing.append(f"{r.get('name', '?')}(급여기록 없음)")
            continue
        it = n.insurance_type
        if it == "NP":
            rec.national_pension_ee = Decimal(str(r.get("ee", 0)))
            rec.national_pension_er = Decimal(str(r.get("er", 0)))
        elif it == "HI":
            rec.health_insurance_ee = Decimal(str(r.get("ee", 0)))
            rec.health_insurance_er = Decimal(str(r.get("er", 0)))
            rec.ltc_insurance_ee = Decimal(str(r.get("ltc_ee", 0)))
            rec.ltc_insurance_er = Decimal(str(r.get("ltc_er", 0)))
        elif it == "EI":
            rec.employment_ins_ee = Decimal(str(r.get("ee", 0)))
            rec.employment_ins_er = Decimal(str(r.get("er", 0)))
        elif it == "AI":
            rec.accident_ins_er = Decimal(str(r.get("er", 0)))
        _recompute(rec)
        rec.is_manual = True
        applied += 1

    n.applied = True
    await db.commit()
    return {
        "insurance_type": n.insurance_type, "label": _INS_LABEL.get(n.insurance_type, n.insurance_type),
        "applied": applied, "skipped": skipped, "missing": missing[:20],
    }


@router.delete("/insurance-notices/{notice_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_insurance_notice(
    notice_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    """통지서 삭제(원본 파일 포함). 이미 반영된 급여 금액은 되돌리지 않음."""
    n = await db.get(PayrollInsuranceNotice, notice_id)
    if n is None:
        raise HTTPException(status_code=404, detail="통지서를 찾을 수 없습니다.")
    await assert_company_access(user, n.company_id, db)
    p = os.path.join(_notice_dir(n.company_id, n.pay_year, n.pay_month), n.stored_name)
    if os.path.isfile(p):
        os.remove(p)
    await db.delete(n)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
