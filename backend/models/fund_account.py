"""자금일보 계좌 모델 (fund_accounts).

한 업체가 은행 계좌를 여러 개(예: 국민 일반 KRW, 국민 외화 USD, 신한 운영 KRW) 가질 수
있으므로 계좌를 등록 관리한다. 같은 통화의 복수 계좌도 계좌별로 분리·잔액집계된다.
company_id 는 NOT NULL(계좌는 업체 전용). 선택적으로 은행양식(컬럼매핑)을 연결한다.
"""

from sqlalchemy import Boolean, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class FundAccount(IntPkMixin, TimestampMixin, Base):
    """자금 계좌(통장) 1개."""

    __tablename__ = "fund_accounts"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(50), nullable=False)  # 별칭: 국민 일반 / 국민 외화
    bank_name: Mapped[str | None] = mapped_column(String(50))  # 은행명
    account_no: Mapped[str | None] = mapped_column(String(50))  # 계좌번호(표시용)
    currency: Mapped[str] = mapped_column(String(10), nullable=False, default="KRW")  # 통화코드
    # 이 계좌 파일의 컬럼 매핑을 제공하는 은행양식(선택)
    bank_format_id: Mapped[int | None] = mapped_column(ForeignKey("bank_formats.id"))
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[int | None] = mapped_column(Integer)
