"""토큰 지갑(Token Wallet) 모델 — 여러 지갑의 배분·소각·락정책과 잔고를 관리.

회사가 발행/보유한 토큰(암호화폐)을 지갑 단위로 등록하고, 지갑 간 이체(입출금)를
사유와 함께 기록한다. 잔고는 기초잔고(엑셀 등에서 가져온 시점의 잔고) + 이후 이체
내역(입금-출금)으로 계산한다(자금일보 FundAccount와 동일한 패턴).
"""

from datetime import date

from sqlalchemy import Boolean, Date, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class TokenWallet(IntPkMixin, TimestampMixin, Base):
    """토큰 지갑 1개."""

    __tablename__ = "token_wallets"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)  # 지갑명(예: Ledger6)
    purpose: Mapped[str | None] = mapped_column(String(100))  # 용도(예: Team, Marketing, 에어드롭)
    address: Mapped[str | None] = mapped_column(String(80), index=True)  # 지갑주소(0x...)
    token_symbol: Mapped[str] = mapped_column(String(20), default="TOKEN")  # 토큰 심볼(여러 토큰 대비)
    tier: Mapped[str | None] = mapped_column(String(20))  # Tier1~4 등 그룹(엑셀 시트 구획)
    allocated_amount: Mapped[float] = mapped_column(Numeric(30, 8), default=0)  # 배분수량
    burned_amount: Mapped[float] = mapped_column(Numeric(30, 8), default=0)  # 소각수량
    opening_balance: Mapped[float] = mapped_column(Numeric(30, 8), default=0)  # 기초잔고(등록 시점 잔고)
    lock_policy: Mapped[str | None] = mapped_column(String(200))  # 락정책 설명(자유 텍스트)
    monthly_unlock_amount: Mapped[float | None] = mapped_column(Numeric(30, 8))  # 매월 락해제 수량
    alloc_date: Mapped[date | None] = mapped_column(Date)  # 배분일/등록일
    memo: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_by: Mapped[int | None] = mapped_column(Integer)


class TokenTransfer(IntPkMixin, TimestampMixin, Base):
    """지갑 간(또는 외부 주소로의) 토큰 이체 1건 — 사유 필수."""

    __tablename__ = "token_transfers"

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id"), nullable=False, index=True
    )
    token_symbol: Mapped[str] = mapped_column(String(20), default="TOKEN")
    txn_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    from_wallet_id: Mapped[int | None] = mapped_column(ForeignKey("token_wallets.id"), index=True)
    to_wallet_id: Mapped[int | None] = mapped_column(ForeignKey("token_wallets.id"), index=True)
    from_external: Mapped[str | None] = mapped_column(String(120))  # 등록 지갑이 아닌 출발지(주소/거래소명 등)
    to_external: Mapped[str | None] = mapped_column(String(120))  # 등록 지갑이 아닌 도착지
    amount: Mapped[float] = mapped_column(Numeric(30, 8), nullable=False)
    reason: Mapped[str] = mapped_column(String(300), nullable=False)  # 이동 사유(필수)
    tx_hash: Mapped[str | None] = mapped_column(String(100))  # 온체인 트랜잭션 해시(선택)
    memo: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[int | None] = mapped_column(Integer)
