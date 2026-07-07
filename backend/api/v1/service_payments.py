"""프리랜서 사업소득 지급 엔드포인트 (원천세 3.3%)."""

from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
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
from core.tax.withholding import calculate_business_income_withholding
from models import Freelancer, ServicePayment, User
from schemas.service_payment import (
    FreelancerCreate,
    FreelancerRead,
    ServicePaymentCreate,
    ServicePaymentRead,
    ServiceWithholdingSummary,
)

router = APIRouter()


# ----- 프리랜서 -----
@router.post(
    "/freelancers", response_model=FreelancerRead, status_code=status.HTTP_201_CREATED
)
async def create_freelancer(
    payload: FreelancerCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Freelancer:
    """프리랜서 등록."""
    await assert_company_access(user, payload.company_id, db)
    fl = Freelancer(**payload.model_dump())
    db.add(fl)
    await db.commit()
    await db.refresh(fl)
    return fl


@router.get("/freelancers", response_model=list[FreelancerRead])
async def list_freelancers(
    company_id: int | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[Freelancer]:
    """프리랜서 목록(권한 있는 업체로 제한)."""
    stmt = select(Freelancer).order_by(Freelancer.id)
    ids = await scoped_company_ids(user, db, company_id)
    if ids is not None:
        if not ids:
            return []
        stmt = stmt.where(Freelancer.company_id.in_(ids))
    return list((await db.execute(stmt)).scalars().all())


# ----- 사업소득 지급 -----
@router.post("", response_model=ServicePaymentRead, status_code=status.HTTP_201_CREATED)
async def create_service_payment(
    payload: ServicePaymentCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> ServicePayment:
    """사업소득 지급 생성(원천징수 3.3% 자동 계산)."""
    await assert_company_access(user, payload.company_id, db)
    await assert_period_open(db, payload.company_id, payload.payment_year, payload.payment_month)
    freelancer = await db.get(Freelancer, payload.freelancer_id)
    if freelancer is None or freelancer.company_id != payload.company_id:
        raise HTTPException(
            status_code=400, detail="프리랜서가 없거나 사업체가 일치하지 않습니다."
        )

    wh = calculate_business_income_withholding(float(payload.gross_amount))
    payment = ServicePayment(
        company_id=payload.company_id,
        freelancer_id=payload.freelancer_id,
        payment_year=payload.payment_year,
        payment_month=payload.payment_month,
        payment_date=payload.payment_date,
        project_name=payload.project_name,
        gross_amount=payload.gross_amount,
        withholding_rate=Decimal("3.3"),
        withholding_tax=Decimal(wh["total_withholding"]),
        net_amount=Decimal(wh["net_amount"]),
        status="DRAFT",
    )
    db.add(payment)
    await db.commit()
    await db.refresh(payment)
    return payment


@router.get("", response_model=list[ServicePaymentRead])
async def list_service_payments(
    company_id: int | None = None,
    year: int | None = None,
    month: int | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[ServicePayment]:
    """사업소득 지급 목록(권한 있는 업체로 제한)."""
    stmt = select(ServicePayment).order_by(ServicePayment.id)
    ids = await scoped_company_ids(user, db, company_id)
    if ids is not None:
        if not ids:
            return []
        stmt = stmt.where(ServicePayment.company_id.in_(ids))
    if year is not None:
        stmt = stmt.where(ServicePayment.payment_year == year)
    if month is not None:
        stmt = stmt.where(ServicePayment.payment_month == month)
    return list((await db.execute(stmt)).scalars().all())


@router.get("/withholding", response_model=ServiceWithholdingSummary)
async def service_withholding_summary(
    company_id: int,
    year: int,
    month: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ServiceWithholdingSummary:
    """사업소득 원천세 집계."""
    await assert_company_access(user, company_id, db)
    stmt = select(ServicePayment).where(
        ServicePayment.company_id == company_id,
        ServicePayment.payment_year == year,
        ServicePayment.payment_month == month,
    )
    payments = list((await db.execute(stmt)).scalars().all())
    gross = sum((p.gross_amount for p in payments), Decimal(0))
    wh = sum((p.withholding_tax for p in payments), Decimal(0))
    net = sum((p.net_amount for p in payments), Decimal(0))
    return ServiceWithholdingSummary(
        company_id=company_id,
        year=year,
        month=month,
        payment_count=len(payments),
        gross_total=gross,
        withholding_total=wh,
        net_total=net,
    )
