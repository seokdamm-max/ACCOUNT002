"""거래처(biz_partners) CRUD 엔드포인트."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import assert_company_access, get_current_user, get_db, require_roles
from models import BizPartner, User
from schemas.biz_partner import BizPartnerCreate, BizPartnerRead, BizPartnerUpdate

router = APIRouter()


@router.get("", response_model=list[BizPartnerRead])
async def list_partners(
    company_id: int | None = None,
    q: str | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[BizPartner]:
    """거래처 목록(공통 + 해당 업체). q 로 상호/사업자번호 검색."""
    stmt = select(BizPartner).where(BizPartner.is_active.is_(True))
    if company_id is not None:
        stmt = stmt.where(
            or_(BizPartner.company_id == company_id, BizPartner.company_id.is_(None))
        )
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(BizPartner.name.ilike(like), BizPartner.biz_no.ilike(like)))
    stmt = stmt.order_by(BizPartner.name, BizPartner.id)
    return list((await db.execute(stmt)).scalars().all())


@router.post("", response_model=BizPartnerRead, status_code=status.HTTP_201_CREATED)
async def create_partner(
    payload: BizPartnerCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> BizPartner:
    """거래처 등록."""
    if payload.company_id is not None:
        await assert_company_access(user, payload.company_id, db)
    partner = BizPartner(**payload.model_dump(), created_by=user.id)
    db.add(partner)
    await db.commit()
    await db.refresh(partner)
    return partner


@router.put("/{partner_id}", response_model=BizPartnerRead)
async def update_partner(
    partner_id: int,
    payload: BizPartnerUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> BizPartner:
    """거래처 수정."""
    partner = await db.get(BizPartner, partner_id)
    if partner is None:
        raise HTTPException(status_code=404, detail="거래처를 찾을 수 없습니다.")
    if partner.company_id is not None:
        await assert_company_access(user, partner.company_id, db)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(partner, field, value)
    await db.commit()
    await db.refresh(partner)
    return partner


@router.delete("/{partner_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_partner(
    partner_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    """거래처 삭제."""
    partner = await db.get(BizPartner, partner_id)
    if partner is None:
        raise HTTPException(status_code=404, detail="거래처를 찾을 수 없습니다.")
    if partner.company_id is not None:
        await assert_company_access(user, partner.company_id, db)
    await db.delete(partner)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
