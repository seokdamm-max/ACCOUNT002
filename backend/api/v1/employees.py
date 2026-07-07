"""직원 CRUD 엔드포인트."""

from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import (
    accessible_company_ids,
    assert_company_access,
    get_current_user,
    get_db,
    require_roles,
)
from core.security import decrypt_api_key
from models import Company, Employee, PayrollRecord, User
from schemas.employee import (
    EmployeeCreate,
    EmployeeRead,
    EmployeeUpdate,
    InsuranceReport,
    InsuranceReportLine,
    SeveranceLine,
    SeveranceReport,
)

router = APIRouter()


def _decrypt_rrn(enc: str | None) -> str | None:
    """주민번호 복호화. 미등록/복호화 실패 시 None."""
    if not enc:
        return None
    try:
        return decrypt_api_key(enc)
    except Exception:  # noqa: BLE001
        return None


def _insurance_line(emp: Employee, report_type: str, report_date: date) -> InsuranceReportLine:
    monthly = (
        Decimal(emp.base_salary or 0)
        + Decimal(emp.meal_allowance or 0)
        + Decimal(emp.transport_allowance or 0)
        + Decimal(emp.other_allowance or 0)
    )
    return InsuranceReportLine(
        employee_id=emp.id,
        emp_no=emp.emp_no,
        name=emp.name,
        department=emp.department,
        position=emp.position,
        emp_type=emp.emp_type,
        report_type=report_type,
        report_date=report_date,
        monthly_salary=monthly,
        resident_reg_no=_decrypt_rrn(emp.resident_reg_no_enc),
        national_pension=emp.national_pension,
        health_insurance=emp.health_insurance,
        employment_ins=emp.employment_ins,
        accident_ins=emp.accident_ins,
    )


async def _get_or_404(db: AsyncSession, employee_id: int) -> Employee:
    employee = await db.get(Employee, employee_id)
    if employee is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="직원을 찾을 수 없습니다."
        )
    return employee


async def _next_emp_no(db: AsyncSession, company: Company) -> str:
    """업체코드 + 4자리 순번(업체별). 예: C003 → C0030001."""
    import re

    prefix = company.code
    pat = re.compile(rf"^{re.escape(prefix)}(\d{{4}})$")
    rows = await db.execute(
        select(Employee.emp_no).where(Employee.company_id == company.id)
    )
    mx = 0
    for (eno,) in rows.all():
        m = pat.match(eno or "")
        if m:
            mx = max(mx, int(m.group(1)))
    return f"{prefix}{mx + 1:04d}"


@router.get("", response_model=list[EmployeeRead])
async def list_employees(
    company_id: int | None = None,
    is_active: bool | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[Employee]:
    """직원 목록 (권한 있는 업체로 제한)."""
    stmt = select(Employee).order_by(Employee.id)
    if company_id is not None:
        await assert_company_access(user, company_id, db)
        stmt = stmt.where(Employee.company_id == company_id)
    else:
        allowed = await accessible_company_ids(user, db)
        if allowed is not None:
            if not allowed:
                return []
            stmt = stmt.where(Employee.company_id.in_(allowed))
    if is_active is not None:
        stmt = stmt.where(Employee.is_active == is_active)
    return list((await db.execute(stmt)).scalars().all())


# /insurance-report 를 /{employee_id} 보다 먼저 등록 (경로 충돌 회피)
@router.get("/insurance-report", response_model=InsuranceReport)
async def insurance_report(
    company_id: int,
    start_date: date,
    end_date: date,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> InsuranceReport:
    """기간 내 입사자(4대보험 취득)·퇴사자(상실) 신고 대상 명단."""
    company = await assert_company_access(user, company_id, db)

    acq_rows = (
        await db.execute(
            select(Employee)
            .where(
                Employee.company_id == company_id,
                Employee.join_date >= start_date,
                Employee.join_date <= end_date,
            )
            .order_by(Employee.join_date, Employee.id)
        )
    ).scalars().all()
    loss_rows = (
        await db.execute(
            select(Employee)
            .where(
                Employee.company_id == company_id,
                Employee.resign_date.is_not(None),
                Employee.resign_date >= start_date,
                Employee.resign_date <= end_date,
            )
            .order_by(Employee.resign_date, Employee.id)
        )
    ).scalars().all()

    return InsuranceReport(
        company_id=company_id,
        company_name=company.name,
        biz_reg_no=company.biz_reg_no,
        start_date=start_date,
        end_date=end_date,
        acquisitions=[_insurance_line(e, "ACQUISITION", e.join_date) for e in acq_rows],
        losses=[_insurance_line(e, "LOSS", e.resign_date) for e in loss_rows],
    )


# /severance 를 /{employee_id} 보다 먼저 등록 (경로 충돌 회피)
@router.get("/severance", response_model=SeveranceReport)
async def severance_report(
    company_id: int,
    as_of: date | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> SeveranceReport:
    """재직 직원 퇴직급여 추계(평균임금 × 근속연수).

    평균임금 = 최근 3개월 급여(gross_pay) 평균, 없으면 기본급+수당.
    퇴직급여 추계 = 평균월임금 × (재직일수/365). 1년 미만은 eligible=False.
    """
    company = await assert_company_access(user, company_id, db)
    as_of = as_of or date.today()

    employees = (
        await db.execute(
            select(Employee).where(
                Employee.company_id == company_id, Employee.is_active.is_(True)
            ).order_by(Employee.id)
        )
    ).scalars().all()

    # 직원별 최근 급여(연·월 내림차순)
    payrolls = (
        await db.execute(
            select(PayrollRecord)
            .where(PayrollRecord.company_id == company_id)
            .order_by(PayrollRecord.pay_year.desc(), PayrollRecord.pay_month.desc())
        )
    ).scalars().all()
    pmap: dict[int, list[PayrollRecord]] = {}
    for p in payrolls:
        pmap.setdefault(p.employee_id, []).append(p)

    lines: list[SeveranceLine] = []
    total = Decimal(0)
    for e in employees:
        ref = as_of
        if e.join_date > ref:
            continue
        tenure_days = (ref - e.join_date).days + 1
        tenure_years = tenure_days / 365

        recent = pmap.get(e.id, [])[:3]
        if recent:
            avg_wage = sum((Decimal(p.gross_pay) for p in recent), Decimal(0)) / len(recent)
            source = "PAYROLL_3M"
        else:
            avg_wage = (
                Decimal(e.base_salary or 0)
                + Decimal(e.meal_allowance or 0)
                + Decimal(e.transport_allowance or 0)
                + Decimal(e.other_allowance or 0)
            )
            source = "EMPLOYEE_BASE"

        estimate = (avg_wage * Decimal(tenure_days) / Decimal(365)).quantize(Decimal("1"))
        lines.append(
            SeveranceLine(
                employee_id=e.id,
                emp_no=e.emp_no,
                name=e.name,
                department=e.department,
                join_date=e.join_date,
                reference_date=ref,
                tenure_days=tenure_days,
                tenure_years=round(tenure_years, 2),
                avg_monthly_wage=avg_wage.quantize(Decimal("1")),
                wage_source=source,
                severance_estimate=estimate,
                eligible=tenure_days >= 365,
            )
        )
        total += estimate

    return SeveranceReport(
        company_id=company_id,
        company_name=company.name,
        as_of=as_of,
        lines=lines,
        total_estimate=total,
    )


@router.get("/{employee_id}", response_model=EmployeeRead)
async def get_employee(
    employee_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Employee:
    """직원 상세 (소속 업체 접근 권한 검사)."""
    employee = await _get_or_404(db, employee_id)
    await assert_company_access(user, employee.company_id, db)
    return employee


@router.post("", response_model=EmployeeRead, status_code=status.HTTP_201_CREATED)
async def create_employee(
    payload: EmployeeCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Employee:
    """직원 생성 (권한 있는 업체에만). 사번 미입력 시 업체코드+순번 자동 할당."""
    company = await assert_company_access(user, payload.company_id, db)

    data = payload.model_dump()
    emp_no = (data.pop("emp_no") or "").strip()
    if emp_no:
        exists = await db.execute(select(Employee).where(Employee.emp_no == emp_no))
        if exists.scalar_one_or_none() is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail="이미 존재하는 사번입니다."
            )
    else:
        emp_no = await _next_emp_no(db, company)
        while (
            await db.execute(select(Employee.id).where(Employee.emp_no == emp_no))
        ).scalar_one_or_none() is not None:
            num = int(emp_no[len(company.code):]) + 1
            emp_no = f"{company.code}{num:04d}"

    employee = Employee(**data, emp_no=emp_no)
    db.add(employee)
    await db.commit()
    await db.refresh(employee)
    return employee


@router.put("/{employee_id}", response_model=EmployeeRead)
async def update_employee(
    employee_id: int,
    payload: EmployeeUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Employee:
    """직원 부분 수정 (소속 업체 권한 검사)."""
    employee = await _get_or_404(db, employee_id)
    await assert_company_access(user, employee.company_id, db)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(employee, field, value)
    await db.commit()
    await db.refresh(employee)
    return employee
