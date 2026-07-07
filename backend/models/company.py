"""사업체 마스터 모델 (companies)."""

from sqlalchemy import Boolean, ForeignKey, SmallInteger, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class Company(IntPkMixin, TimestampMixin, Base):
    """사업체 마스터.

    biz_type(조직형태)와 vat_type(과세유형)은 서로 독립된 축이다.
    예: 주식회사(CORP_STOCK) + 일반과세(GENERAL), 개인사업자(INDIVIDUAL) + 간이과세(SIMPLIFIED).
    """

    __tablename__ = "companies"

    code: Mapped[str] = mapped_column(String(10), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    corp_reg_no: Mapped[str | None] = mapped_column(String(13))  # 법인등록번호
    biz_reg_no: Mapped[str] = mapped_column(String(10), nullable=False)  # 사업자번호
    # 조직형태: CORP_STOCK|CORP_LLC|CORP_LLLC|CORP_LP|CORP_GP|CORP_ETC|INDIVIDUAL
    biz_type: Mapped[str] = mapped_column(String(20), nullable=False)
    industry_type: Mapped[str] = mapped_column(String(30), nullable=False)  # IT_CONSULTING | ECOMMERCE
    vat_type: Mapped[str] = mapped_column(String(20), nullable=False)  # GENERAL | SIMPLIFIED | EXEMPT
    fiscal_year_end: Mapped[int] = mapped_column(SmallInteger, default=12)  # 결산월
    representative_name: Mapped[str | None] = mapped_column(String(50))
    address: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # 등록자(소유자). 보조관리자는 본인이 등록한 업체를 자동 소유한다.
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True)
