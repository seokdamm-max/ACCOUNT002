"""초기 관리자 계정 시드.

config 의 INITIAL_ADMIN_EMAIL / INITIAL_ADMIN_PASSWORD 사용.
운영 환경에서는 .env 로 반드시 교체할 것.
"""

from config import settings
from core.security import hash_password


def admin_row() -> dict:
    """초기 ADMIN 사용자 dict 반환."""
    return {
        "email": settings.INITIAL_ADMIN_EMAIL,
        "hashed_password": hash_password(settings.INITIAL_ADMIN_PASSWORD),
        "full_name": "시스템 관리자",
        "role": "ADMIN",
        "is_active": True,
        # 기본 비밀번호로 시드되므로 최초 로그인 시 변경을 강제한다.
        "must_change_password": True,
    }
