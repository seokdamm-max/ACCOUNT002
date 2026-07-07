"""업체 접근 권한 매핑 (company_access).

주관리자(ADMIN)가 보조관리자(MANAGER)에게 특정 업체 접근 권한을 부여한다.
업체를 등록한 보조관리자는 생성 시 자동으로 1행이 추가된다(자동 소유).
주관리자는 이 테이블과 무관하게 전체 업체에 접근한다.
"""

from sqlalchemy import ForeignKey, Integer, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class CompanyAccess(IntPkMixin, TimestampMixin, Base):
    """(사용자 ↔ 업체) 접근 권한 1건."""

    __tablename__ = "company_access"
    __table_args__ = (UniqueConstraint("user_id", "company_id", name="uq_company_access_user_company"),)

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"), nullable=False, index=True
    )
    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
