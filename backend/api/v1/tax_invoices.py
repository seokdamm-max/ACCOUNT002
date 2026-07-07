"""세금계산서 CRUD + 미발행 경고 (DEV_SPEC §6)."""

from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import extract, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import (
    assert_company_access,
    assert_period_open,
    get_current_user,
    get_db,
    require_roles,
    scoped_company_ids,
)
from core.tax.invoice import compute_amounts, issue_deadline
from models import Company, TaxInvoice, User
from schemas.tax_invoice import (
    SimplifiedEstimate,
    TaxInvoiceCreate,
    TaxInvoiceRead,
    TaxInvoiceUpdate,
    UnissuedWarning,
    VatSide,
    VatSummary,
)

router = APIRouter()


async def _get_or_404(db: AsyncSession, invoice_id: int) -> TaxInvoice:
    inv = await db.get(TaxInvoice, invoice_id)
    if inv is None:
        raise HTTPException(status_code=404, detail="세금계산서를 찾을 수 없습니다.")
    return inv


@router.get("", response_model=list[TaxInvoiceRead])
async def list_invoices(
    company_id: int | None = None,
    year: int | None = None,
    invoice_type: str | None = None,
    status_filter: str | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[TaxInvoice]:
    """세금계산서 목록(권한 있는 업체로 제한)."""
    stmt = select(TaxInvoice).order_by(TaxInvoice.issue_date.desc(), TaxInvoice.id.desc())
    ids = await scoped_company_ids(user, db, company_id)
    if ids is not None:
        if not ids:
            return []
        stmt = stmt.where(TaxInvoice.company_id.in_(ids))
    if year is not None:
        stmt = stmt.where(extract("year", TaxInvoice.issue_date) == year)
    if invoice_type is not None:
        stmt = stmt.where(TaxInvoice.invoice_type == invoice_type)
    if status_filter is not None:
        stmt = stmt.where(TaxInvoice.status == status_filter)
    return list((await db.execute(stmt)).scalars().all())


# /unissued 를 /{id} 보다 먼저 등록 (경로 충돌 회피)
@router.get("/unissued", response_model=list[UnissuedWarning])
async def unissued_warnings(
    company_id: int | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[UnissuedWarning]:
    """발행 대기(DRAFT 매출) 세금계산서의 발행기한 경고."""
    stmt = select(TaxInvoice).where(
        TaxInvoice.invoice_type == "ISSUE", TaxInvoice.status == "DRAFT"
    )
    ids = await scoped_company_ids(user, db, company_id)
    if ids is not None:
        if not ids:
            return []
        stmt = stmt.where(TaxInvoice.company_id.in_(ids))
    rows = (await db.execute(stmt.order_by(TaxInvoice.issue_date))).scalars().all()

    today = date.today()
    out: list[UnissuedWarning] = []
    for inv in rows:
        deadline = issue_deadline(inv.issue_date)
        days_left = (deadline - today).days
        out.append(
            UnissuedWarning(
                id=inv.id,
                company_id=inv.company_id,
                issue_date=inv.issue_date,
                counterpart_name=inv.counterpart_name,
                total_amount=inv.total_amount,
                deadline=deadline,
                days_left=days_left,
                overdue=days_left < 0,
                imminent=0 <= days_left <= 7,
            )
        )
    return out


# /vat-summary 도 /{id} 보다 먼저 등록 (경로 충돌 회피)
@router.get("/vat-summary", response_model=VatSummary)
async def vat_summary(
    company_id: int,
    start_date: date,
    end_date: date,
    value_added_rate: Decimal = Decimal("0.15"),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> VatSummary:
    """기간 내 세금계산서를 집계해 부가세 납부(환급)세액 산출.

    - 매출세액 − 매입세액 = 납부세액 (일반과세).
    - 간이과세는 공급대가 × 부가가치율 × 10% − 매입세액공제로 추정.
    - 면세사업자는 신고 대상이 아님(payable=0).
    """
    await assert_company_access(user, company_id, db)
    company = await db.get(Company, company_id)
    if company is None:
        raise HTTPException(status_code=404, detail="업체를 찾을 수 없습니다.")

    rows = (
        await db.execute(
            select(TaxInvoice).where(
                TaxInvoice.company_id == company_id,
                TaxInvoice.issue_date >= start_date,
                TaxInvoice.issue_date <= end_date,
            )
        )
    ).scalars().all()

    sales = VatSide()
    purchase = VatSide()
    for inv in rows:
        side = sales if inv.invoice_type == "ISSUE" else purchase
        supply = Decimal(inv.supply_amount or 0)
        tax = Decimal(inv.tax_amount or 0)
        side.count += 1
        side.total_supply += supply
        side.total_vat += tax
        if inv.trade_type == "ZERO":
            side.zero_supply += supply
        elif inv.trade_type == "EXEMPT":
            side.exempt_supply += supply
        else:  # TAXABLE
            side.taxable_supply += supply
            side.taxable_vat += tax

    output_vat = sales.taxable_vat
    input_vat = purchase.taxable_vat

    simplified: SimplifiedEstimate | None = None
    if company.vat_type == "EXEMPT":
        payable = Decimal(0)
    elif company.vat_type == "SIMPLIFIED":
        supply_with_vat = sum(
            (Decimal(inv.total_amount or 0) for inv in rows if inv.invoice_type == "ISSUE"),
            Decimal(0),
        )
        input_deduction = purchase.taxable_supply * Decimal("0.005")
        estimated = supply_with_vat * value_added_rate * Decimal("0.1") - input_deduction
        if estimated < 0:
            estimated = Decimal(0)
        simplified = SimplifiedEstimate(
            value_added_rate=value_added_rate,
            supply_with_vat=supply_with_vat,
            input_deduction=input_deduction,
            estimated=estimated,
        )
        payable = estimated
    else:  # GENERAL
        payable = output_vat - input_vat

    return VatSummary(
        company_id=company.id,
        company_name=company.name,
        vat_type=company.vat_type,
        biz_type=company.biz_type,
        start_date=start_date,
        end_date=end_date,
        sales=sales,
        purchase=purchase,
        output_vat=output_vat,
        input_vat=input_vat,
        payable=payable,
        simplified=simplified,
    )


@router.get("/{invoice_id}", response_model=TaxInvoiceRead)
async def get_invoice(
    invoice_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TaxInvoice:
    inv = await _get_or_404(db, invoice_id)
    await assert_company_access(user, inv.company_id, db)
    return inv


@router.post("", response_model=TaxInvoiceRead, status_code=status.HTTP_201_CREATED)
async def create_invoice(
    payload: TaxInvoiceCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> TaxInvoice:
    """세금계산서 생성 (권한 있는 업체에만, 세액/합계 자동 계산)."""
    await assert_company_access(user, payload.company_id, db)
    await assert_period_open(db, payload.company_id, payload.issue_date.year, payload.issue_date.month)
    tax, total = compute_amounts(
        float(payload.supply_amount),
        payload.trade_type,
        float(payload.tax_amount) if payload.tax_amount is not None else None,
    )
    inv = TaxInvoice(
        company_id=payload.company_id,
        invoice_no=payload.invoice_no,
        invoice_type=payload.invoice_type,
        trade_type=payload.trade_type,
        issue_date=payload.issue_date,
        supply_amount=payload.supply_amount,
        tax_amount=tax,
        total_amount=total,
        counterpart_biz_no=payload.counterpart_biz_no,
        counterpart_name=payload.counterpart_name,
        items=payload.items,
        status="DRAFT",
    )
    db.add(inv)
    await db.commit()
    await db.refresh(inv)
    return inv


@router.put("/{invoice_id}", response_model=TaxInvoiceRead)
async def update_invoice(
    invoice_id: int,
    payload: TaxInvoiceUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> TaxInvoice:
    """부분 수정 (소속 업체 권한 검사, 공급가/세액 변경 시 합계 재계산)."""
    inv = await _get_or_404(db, invoice_id)
    await assert_company_access(user, inv.company_id, db)
    await assert_period_open(db, inv.company_id, inv.issue_date.year, inv.issue_date.month)
    data = payload.model_dump(exclude_unset=True)
    new_issue = data.get("issue_date")
    if new_issue is not None and (new_issue.year, new_issue.month) != (inv.issue_date.year, inv.issue_date.month):
        await assert_period_open(db, inv.company_id, new_issue.year, new_issue.month)
    for field, value in data.items():
        setattr(inv, field, value)

    # 금액 관련 필드가 바뀌면 재계산
    if {"supply_amount", "tax_amount", "trade_type"} & data.keys():
        tax, total = compute_amounts(
            float(inv.supply_amount),
            inv.trade_type,
            float(data["tax_amount"]) if "tax_amount" in data else None,
        )
        inv.tax_amount = tax
        inv.total_amount = total

    await db.commit()
    await db.refresh(inv)
    return inv


@router.delete("/{invoice_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_invoice(
    invoice_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    """세금계산서 삭제 (소속 업체 권한 검사, DRAFT 만 가능)."""
    inv = await _get_or_404(db, invoice_id)
    await assert_company_access(user, inv.company_id, db)
    await assert_period_open(db, inv.company_id, inv.issue_date.year, inv.issue_date.month)
    if inv.status != "DRAFT":
        raise HTTPException(
            status_code=400, detail="발행 완료된 계산서는 삭제할 수 없습니다."
        )
    await db.delete(inv)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
