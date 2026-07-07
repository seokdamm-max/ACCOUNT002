"""프리랜서 및 사업소득 지급 모델 (freelancers, service_payments)."""

from datetime import date

from sqlalchemy import (
    Boolean,
    Date,
    ForeignKey,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin


class Freelancer(IntPkMixin, Base):
    """사업소득 지급 대상 프리랜서."""

    __tablename__ = "freelancers"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(50), nullable=False)
    resident_reg_no_enc: Mapped[str | None] = mapped_column(Text)
    bank_code: Mapped[str | None] = mapped_column(String(10))
    bank_account_enc: Mapped[str | None] = mapped_column(Text)
    payment_type: Mapped[str] = mapped_column(String(20), default="BUSINESS")  # BUSINESS(3.3%)|OTHER
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class ServicePayment(IntPkMixin, Base):
    """프리랜서 사업소득 지급 내역(원천징수 3.3%)."""

    __tablename__ = "service_payments"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    freelancer_id: Mapped[int] = mapped_column(
        ForeignKey("freelancers.id"), nullable=False, index=True
    )
    payment_year: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    payment_month: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    project_name: Mapped[str | None] = mapped_column(String(200))
    payment_date: Mapped[date] = mapped_column(Date, nullable=False)
    gross_amount: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)
    withholding_rate: Mapped[float] = mapped_column(Numeric(5, 2), default=3.3)
    withholding_tax: Mapped[float] = mapped_column(Numeric(10, 2), nullable=False)
    net_amount: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="DRAFT")
    journal_entry_id: Mapped[int | None] = mapped_column(Integer)
