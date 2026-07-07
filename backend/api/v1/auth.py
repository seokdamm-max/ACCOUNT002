"""인증 엔드포인트 (로그인, 내 정보, 사용자 생성, Google OAuth)."""

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import RedirectResponse
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_current_user, get_db, require_roles
from authlib.integrations.starlette_client import OAuth
from config import settings
from core.security import create_access_token, hash_password, verify_password
from models import CompanyAccess, User
from schemas.token import Token
from schemas.user import (
    ChangePasswordRequest,
    SignupRequest,
    UserCompaniesSet,
    UserCreate,
    UserRead,
)

router = APIRouter()

# Google OAuth 클라이언트 설정
_oauth = OAuth()
_oauth.register(
    name="google",
    client_id=settings.GOOGLE_CLIENT_ID,
    client_secret=settings.GOOGLE_CLIENT_SECRET,
    server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
    client_kwargs={"scope": "openid email profile"},
)


@router.post("/login", response_model=Token)
async def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db),
) -> Token:
    """이메일(username 필드)+비밀번호로 로그인하고 JWT 를 발급한다."""
    result = await db.execute(select(User).where(User.email == form_data.username))
    user = result.scalar_one_or_none()

    if (
        user is None
        or user.hashed_password is None  # OAuth 전용 계정은 비밀번호 로그인 불가
        or not verify_password(form_data.password, user.hashed_password)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="이메일 또는 비밀번호가 올바르지 않습니다.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if user.approval_status == "PENDING":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="관리자 승인 대기 중인 계정입니다. 승인 후 로그인할 수 있습니다.",
        )
    if user.approval_status == "REJECTED":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="가입이 거절된 계정입니다."
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="비활성화된 계정입니다."
        )

    token = create_access_token(subject=user.id, role=user.role)
    return Token(access_token=token)


@router.post("/signup", response_model=UserRead, status_code=status.HTTP_201_CREATED)
async def signup(
    payload: SignupRequest,
    db: AsyncSession = Depends(get_db),
) -> User:
    """셀프 회원가입(공개). 계정은 PENDING 상태로 생성되며 관리자 승인 후 로그인 가능."""
    exists = await db.execute(select(User).where(User.email == payload.email))
    if exists.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="이미 가입된 이메일입니다."
        )

    user = User(
        email=payload.email,
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name,
        role="MANAGER",
        approval_status="PENDING",
        is_active=True,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


@router.get("/google")
async def google_login(request: Request):
    """Google OAuth 인증 시작 — Google 동의 화면으로 리다이렉트한다."""
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=501, detail="Google OAuth 미설정 (GOOGLE_CLIENT_ID 필요)")
    redirect_uri = f"{settings.OAUTH_REDIRECT_BASE}/api/v1/auth/google/callback"
    return await _oauth.google.authorize_redirect(request, redirect_uri)


@router.get("/google/callback")
async def google_callback(request: Request, db: AsyncSession = Depends(get_db)):
    """Google OAuth 콜백 — code 교환 후 JWT 발급, 프론트엔드로 리다이렉트."""
    try:
        token = await _oauth.google.authorize_access_token(request)
    except Exception:
        raise HTTPException(status_code=400, detail="Google OAuth 인증 실패")

    userinfo = token.get("userinfo") or {}
    email = userinfo.get("email")
    if not email:
        raise HTTPException(status_code=400, detail="Google 계정에서 이메일을 가져올 수 없습니다.")

    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()

    if user is None:
        # Google 최초 로그인도 관리자 승인 대상(PENDING).
        user = User(
            email=email,
            hashed_password=None,
            full_name=userinfo.get("name"),
            oauth_provider="google",
            oauth_sub=userinfo.get("sub"),
            role="MANAGER",
            approval_status="PENDING",
            is_active=True,
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)
    elif user.oauth_sub is None:
        # 기존 이메일/비밀번호 계정에 Google 연결
        user.oauth_provider = "google"
        user.oauth_sub = userinfo.get("sub")
        await db.commit()

    if user.approval_status != "APPROVED" or not user.is_active:
        # 승인 전/비활성 계정은 토큰 없이 안내 페이지로 리다이렉트
        return RedirectResponse(url=f"{settings.FRONTEND_URL}/login?pending=1")

    jwt = create_access_token(subject=user.id, role=user.role)
    return RedirectResponse(url=f"{settings.FRONTEND_URL}/login?token={jwt}")


@router.post("/refresh", response_model=Token)
async def refresh_token(current_user: User = Depends(get_current_user)) -> Token:
    """유효한 토큰을 새 토큰으로 교체(활동 중 세션 자동 연장).

    프론트엔드가 사용자 활동(API 호출) 중 토큰이 일정 시간 지나면 호출한다.
    토큰이 이미 만료됐다면 get_current_user 가 401 을 반환하므로 연장되지 않는다.
    """
    token = create_access_token(subject=current_user.id, role=current_user.role)
    return Token(access_token=token)


@router.get("/me", response_model=UserRead)
async def read_me(current_user: User = Depends(get_current_user)) -> User:
    """현재 로그인한 사용자 정보를 반환한다."""
    return current_user


@router.post("/change-password", response_model=UserRead)
async def change_password(
    payload: ChangePasswordRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> User:
    """본인 비밀번호(및 선택적으로 아이디=이메일) 변경. 최초 강제변경에도 사용."""
    if current_user.hashed_password is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="비밀번호가 설정되지 않은 계정입니다(OAuth 전용).",
        )
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="현재 비밀번호가 올바르지 않습니다.",
        )
    if payload.new_password == payload.current_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="새 비밀번호가 기존 비밀번호와 동일합니다.",
        )

    # 아이디(이메일) 변경 요청 시 중복 검사
    if payload.new_email and payload.new_email != current_user.email:
        exists = await db.execute(select(User).where(User.email == payload.new_email))
        if exists.scalar_one_or_none() is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail="이미 사용 중인 이메일입니다."
            )
        current_user.email = payload.new_email

    current_user.hashed_password = hash_password(payload.new_password)
    current_user.must_change_password = False
    await db.commit()
    await db.refresh(current_user)
    return current_user


@router.post("/users", response_model=UserRead, status_code=status.HTTP_201_CREATED)
async def create_user(
    payload: UserCreate,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_roles("ADMIN")),
) -> User:
    """신규 사용자 생성 (ADMIN 전용)."""
    exists = await db.execute(select(User).where(User.email == payload.email))
    if exists.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="이미 존재하는 이메일입니다."
        )

    user = User(
        email=payload.email,
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name,
        role=payload.role,
        approval_status="APPROVED",  # 관리자가 직접 만든 계정은 즉시 승인
        is_active=True,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


# ---------- 사용자 관리 (ADMIN: 목록/승인/거절) ----------

@router.get("/users", response_model=list[UserRead])
async def list_users(
    approval_status: str | None = None,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_roles("ADMIN")),
) -> list[User]:
    """사용자 목록 (ADMIN). approval_status 로 필터 가능(PENDING 등)."""
    stmt = select(User).order_by(User.id.desc())
    if approval_status is not None:
        stmt = stmt.where(User.approval_status == approval_status)
    return list((await db.execute(stmt)).scalars().all())


async def _get_user_or_404(db: AsyncSession, user_id: int) -> User:
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="사용자를 찾을 수 없습니다.")
    return user


@router.post("/users/{user_id}/approve", response_model=UserRead)
async def approve_user(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_roles("ADMIN")),
) -> User:
    """가입 승인 (PENDING/REJECTED → APPROVED, 활성화)."""
    user = await _get_user_or_404(db, user_id)
    user.approval_status = "APPROVED"
    user.is_active = True
    await db.commit()
    await db.refresh(user)
    return user


@router.post("/users/{user_id}/reject", response_model=UserRead)
async def reject_user(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_roles("ADMIN")),
) -> User:
    """가입 거절 (REJECTED + 비활성). 본인 계정은 거절 불가."""
    user = await _get_user_or_404(db, user_id)
    if user.id == admin.id:
        raise HTTPException(status_code=400, detail="본인 계정은 거절할 수 없습니다.")
    user.approval_status = "REJECTED"
    user.is_active = False
    await db.commit()
    await db.refresh(user)
    return user


@router.get("/users/{user_id}/companies")
async def get_user_companies(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_roles("ADMIN")),
) -> dict:
    """사용자의 접근 가능 업체 id 목록(주관리자 전용)."""
    rows = await db.execute(
        select(CompanyAccess.company_id).where(CompanyAccess.user_id == user_id)
    )
    return {"user_id": user_id, "company_ids": [cid for (cid,) in rows.all()]}


@router.put("/users/{user_id}/companies")
async def set_user_companies(
    user_id: int,
    body: UserCompaniesSet,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_roles("ADMIN")),
) -> dict:
    """사용자의 접근 가능 업체를 일괄 설정(주관리자 전용)."""
    if await db.get(User, user_id) is None:
        raise HTTPException(status_code=404, detail="사용자를 찾을 수 없습니다.")
    existing = {
        cid
        for (cid,) in (
            await db.execute(
                select(CompanyAccess.company_id).where(CompanyAccess.user_id == user_id)
            )
        ).all()
    }
    target = set(body.company_ids)
    # 추가
    for cid in target - existing:
        db.add(CompanyAccess(user_id=user_id, company_id=cid))
    # 회수
    for cid in existing - target:
        row = (
            await db.execute(
                select(CompanyAccess).where(
                    CompanyAccess.user_id == user_id, CompanyAccess.company_id == cid
                )
            )
        ).scalar_one_or_none()
        if row is not None:
            await db.delete(row)
    await db.commit()
    return {"user_id": user_id, "company_ids": sorted(target)}
