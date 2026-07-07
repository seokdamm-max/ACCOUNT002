"""사용자 모델 (users) — 인증/권한."""

from sqlalchemy import Boolean, String
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class User(IntPkMixin, TimestampMixin, Base):
    """로그인 사용자. role 로 접근 권한을 구분한다."""

    __tablename__ = "users"

    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    hashed_password: Mapped[str | None] = mapped_column(String(255), nullable=True)  # OAuth 유저는 null
    full_name: Mapped[str | None] = mapped_column(String(100))
    role: Mapped[str] = mapped_column(String(20), default="MANAGER")  # ADMIN | MANAGER
    # 셀프 회원가입 승인 흐름: PENDING(승인대기) | APPROVED(승인) | REJECTED(거절)
    approval_status: Mapped[str] = mapped_column(String(20), default="APPROVED")
    # 기본 비밀번호로 만든 계정은 최초 로그인 시 비밀번호 변경을 강제한다.
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    oauth_provider: Mapped[str | None] = mapped_column(String(50))   # 'google'
    oauth_sub: Mapped[str | None] = mapped_column(String(255), unique=True)  # Google sub ID
