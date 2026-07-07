"""공통 API 의존성 (DB 세션, 인증, 권한)."""

from collections.abc import AsyncGenerator, Callable

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.security import decode_access_token
from database.connection import get_session
from models import Company, CompanyAccess, PeriodClose, User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")

_CREDENTIALS_EXC = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="자격 증명을 확인할 수 없습니다.",
    headers={"WWW-Authenticate": "Bearer"},
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """라우트에서 사용할 async DB 세션 의존성."""
    async for session in get_session():
        yield session


async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    """JWT 를 검증하고 현재 사용자를 반환한다."""
    try:
        payload = decode_access_token(token)
        user_id = payload.get("sub")
        if user_id is None:
            raise _CREDENTIALS_EXC
    except jwt.PyJWTError:
        raise _CREDENTIALS_EXC

    user = await db.get(User, int(user_id))
    if user is None or not user.is_active:
        raise _CREDENTIALS_EXC
    return user


def require_roles(*roles: str) -> Callable:
    """허용 역할 목록을 받는 의존성 팩토리. 미허용 시 403."""

    async def _checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="이 작업을 수행할 권한이 없습니다.",
            )
        return current_user

    return _checker


# ---------- 업체 접근 권한 (주관리자=ADMIN 전체 / 보조관리자=MANAGER 권한 업체만) ----------

def is_primary_admin(user: User) -> bool:
    """주관리자(전체 업체 접근) 여부."""
    return user.role == "ADMIN"


async def accessible_company_ids(user: User, db: AsyncSession) -> set[int] | None:
    """접근 가능한 업체 id 집합. 주관리자는 None(=전체 제한 없음)."""
    if is_primary_admin(user):
        return None
    rows = await db.execute(
        select(CompanyAccess.company_id).where(CompanyAccess.user_id == user.id)
    )
    ids = {cid for (cid,) in rows.all()}
    owned = await db.execute(select(Company.id).where(Company.created_by == user.id))
    ids.update(cid for (cid,) in owned.all())
    return ids


async def can_access_company(user: User, company_id: int, db: AsyncSession) -> bool:
    """해당 사용자가 특정 업체에 접근 가능한지."""
    allowed = await accessible_company_ids(user, db)
    return allowed is None or company_id in allowed


async def scoped_company_ids(
    user: User, db: AsyncSession, company_id: int | None
) -> list[int] | None:
    """목록 엔드포인트용 회사 필터.

    - company_id 지정: 접근 권한 검사 후 [company_id] 반환(권한 없으면 403/404).
    - 미지정: 주관리자 None(=전체), 보조관리자는 접근 가능 id 리스트(빈 리스트 가능).
    반환 None = 필터 없음(전체). 리스트 = 해당 id 로 제한.
    """
    if company_id is not None:
        await assert_company_access(user, company_id, db)
        return [company_id]
    allowed = await accessible_company_ids(user, db)
    return None if allowed is None else list(allowed)


async def assert_company_access(user: User, company_id: int, db: AsyncSession) -> Company:
    """company_id 접근 권한을 강제. 미존재 404, 권한없음 403. 통과 시 Company 반환."""
    company = await db.get(Company, company_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="사업체를 찾을 수 없습니다.")
    if not await can_access_company(user, company_id, db):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="이 사업체에 접근할 권한이 없습니다."
        )
    return company


async def assert_period_open(
    db: AsyncSession, company_id: int, year: int, month: int
) -> None:
    """해당 회사·연월이 마감(전기 잠금)되었으면 423으로 차단."""
    row = (
        await db.execute(
            select(PeriodClose).where(
                PeriodClose.company_id == company_id,
                PeriodClose.year == year,
                PeriodClose.month == month,
                PeriodClose.is_closed.is_(True),
            )
        )
    ).scalar_one_or_none()
    if row is not None:
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail=f"{year}년 {month}월은 마감되어 수정할 수 없습니다. 월마감을 해제하세요.",
        )
