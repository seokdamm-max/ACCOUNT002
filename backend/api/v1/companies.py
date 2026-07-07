"""사업체 CRUD 엔드포인트."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import (
    accessible_company_ids,
    assert_company_access,
    get_current_user,
    get_db,
    is_primary_admin,
    require_roles,
)
from models import Company, CompanyAccess, User
from schemas.company import (
    CompanyAccessGrant,
    CompanyCreate,
    CompanyMember,
    CompanyRead,
    CompanyUpdate,
)

router = APIRouter()


async def _next_company_code(db: AsyncSession) -> str:
    """기존 코드 중 C### 패턴의 숫자 최댓값 + 1 을 C%03d 로 반환(코드 재사용 방지)."""
    import re

    rows = await db.execute(select(Company.code))
    mx = 0
    for (code,) in rows.all():
        m = re.fullmatch(r"C(\d+)", code or "")
        if m:
            mx = max(mx, int(m.group(1)))
    return f"C{mx + 1:03d}"


async def _get_or_404(db: AsyncSession, company_id: int) -> Company:
    company = await db.get(Company, company_id)
    if company is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="사업체를 찾을 수 없습니다."
        )
    return company


@router.get("", response_model=list[CompanyRead])
async def list_companies(
    is_active: bool | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[Company]:
    """사업체 목록. 주관리자는 전체, 보조관리자는 권한 있는 업체만."""
    stmt = select(Company).order_by(Company.code)
    if is_active is not None:
        stmt = stmt.where(Company.is_active == is_active)

    allowed = await accessible_company_ids(user, db)
    if allowed is not None:  # 보조관리자 → 권한 업체로 제한
        if not allowed:
            return []
        stmt = stmt.where(Company.id.in_(allowed))
    return list((await db.execute(stmt)).scalars().all())


@router.get("/{company_id}", response_model=CompanyRead)
async def get_company(
    company_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Company:
    """사업체 상세 (접근 권한 검사)."""
    return await assert_company_access(user, company_id, db)


@router.post(
    "", response_model=CompanyRead, status_code=status.HTTP_201_CREATED
)
async def create_company(
    payload: CompanyCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Company:
    """사업체 생성 (주관리자/보조관리자). 등록자가 소유자가 된다.

    code 미입력 시 자동 할당(C001, C002, …). 입력 시 중복 검사.
    """
    data = payload.model_dump()
    code = (data.pop("code") or "").strip()
    if code:
        exists = await db.execute(select(Company).where(Company.code == code))
        if exists.scalar_one_or_none() is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail="이미 존재하는 사업체 코드입니다."
            )
    else:
        # 자동 할당 (만일의 충돌 대비 재시도)
        code = await _next_company_code(db)
        while (
            await db.execute(select(Company.id).where(Company.code == code))
        ).scalar_one_or_none() is not None:
            num = int(code[1:]) + 1
            code = f"C{num:03d}"

    company = Company(**data, code=code, created_by=user.id)
    db.add(company)
    await db.flush()
    # 보조관리자는 본인이 등록한 업체에 자동 접근 권한 부여
    if not is_primary_admin(user):
        db.add(CompanyAccess(user_id=user.id, company_id=company.id))
    await db.commit()
    await db.refresh(company)
    return company


@router.put("/{company_id}", response_model=CompanyRead)
async def update_company(
    company_id: int,
    payload: CompanyUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Company:
    """사업체 부분 수정 (권한 있는 업체만)."""
    company = await assert_company_access(user, company_id, db)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(company, field, value)
    await db.commit()
    await db.refresh(company)
    return company


@router.delete("/{company_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_company(
    company_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    """사업체 소프트 삭제 (권한 있는 업체만): is_active=False. 회계 이력 보존."""
    company = await assert_company_access(user, company_id, db)
    company.is_active = False
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------- 담당자(보조관리자) 배정 — 주관리자 전용 ----------

@router.get("/{company_id}/members", response_model=list[CompanyMember])
async def list_company_members(
    company_id: int,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_roles("ADMIN")),
) -> list[dict]:
    """업체에 접근 권한이 있는 사용자 목록(주관리자 전용)."""
    await _get_or_404(db, company_id)
    rows = await db.execute(
        select(User.id, User.email, User.full_name)
        .join(CompanyAccess, CompanyAccess.user_id == User.id)
        .where(CompanyAccess.company_id == company_id)
        .order_by(User.id)
    )
    return [{"user_id": uid, "email": email, "full_name": name} for uid, email, name in rows.all()]


@router.post("/{company_id}/members", status_code=status.HTTP_201_CREATED)
async def add_company_member(
    company_id: int,
    body: CompanyAccessGrant,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_roles("ADMIN")),
) -> dict:
    """업체 접근 권한 부여(주관리자 전용)."""
    await _get_or_404(db, company_id)
    dup = await db.execute(
        select(CompanyAccess).where(
            CompanyAccess.company_id == company_id, CompanyAccess.user_id == body.user_id
        )
    )
    if dup.scalar_one_or_none() is None:
        db.add(CompanyAccess(user_id=body.user_id, company_id=company_id))
        await db.commit()
    return {"company_id": company_id, "user_id": body.user_id, "granted": True}


@router.delete("/{company_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_company_member(
    company_id: int,
    user_id: int,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_roles("ADMIN")),
) -> Response:
    """업체 접근 권한 회수(주관리자 전용)."""
    row = await db.execute(
        select(CompanyAccess).where(
            CompanyAccess.company_id == company_id, CompanyAccess.user_id == user_id
        )
    )
    access = row.scalar_one_or_none()
    if access is not None:
        await db.delete(access)
        await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
