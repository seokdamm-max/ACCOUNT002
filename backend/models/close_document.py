"""월간 마감 자료 체크리스트 + 첨부 문서 모델.

회사·연월 단위로 '받아야 할 자료'(법인카드 내역, 세금계산서, 급여대장,
4대보험·원천세 신고 자료 등)를 항목으로 관리하고, 각 항목에 엑셀/PDF 원본을 첨부한다.
"""

from sqlalchemy import Boolean, ForeignKey, Integer, SmallInteger, String
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class CloseChecklistItem(IntPkMixin, TimestampMixin, Base):
    """월마감 '받아야 할 자료' 체크리스트 항목(회사·연월별)."""

    __tablename__ = "close_checklist_items"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    year: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    month: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    doc_type: Mapped[str] = mapped_column(String(30), nullable=False)  # CARD_USAGE 등 / ETC
    title: Mapped[str] = mapped_column(String(100), nullable=False)
    status: Mapped[str] = mapped_column(
        String(12), default="PENDING", nullable=False
    )  # PENDING | RECEIVED | NA
    memo: Mapped[str | None] = mapped_column(String(300))
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    created_by: Mapped[int | None] = mapped_column(Integer)  # users.id


class CloseAttachment(IntPkMixin, TimestampMixin, Base):
    """체크리스트 항목에 첨부된 파일(디스크 저장 메타데이터)."""

    __tablename__ = "close_attachments"

    checklist_id: Mapped[int] = mapped_column(
        ForeignKey("close_checklist_items.id"), nullable=False, index=True
    )
    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    orig_name: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_name: Mapped[str] = mapped_column(String(255), nullable=False)
    mime: Mapped[str | None] = mapped_column(String(100))
    size: Mapped[int] = mapped_column(Integer, default=0)
    uploaded_by: Mapped[int | None] = mapped_column(Integer)  # users.id
