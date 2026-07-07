"""토큰 지갑(TokenWallet) 관리 + 지갑 간 이체(TokenTransfer, 사유 필수) 엔드포인트."""

from collections import defaultdict
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import assert_company_access, get_current_user, get_db, require_roles
from models import TokenTransfer, TokenWallet, User
from schemas.token_wallet import (
    TokenTransferCreate,
    TokenTransferRead,
    TokenTransferUpdate,
    TokenWalletCreate,
    TokenWalletRead,
    TokenWalletUpdate,
)

router = APIRouter()


async def _balances(db: AsyncSession, company_id: int) -> dict[int, dict[str, Decimal]]:
    """지갑별 입금합/출금합(이체 기준). 잔고 = opening_balance + in_total - out_total."""
    rows = (
        await db.execute(select(TokenTransfer).where(TokenTransfer.company_id == company_id))
    ).scalars().all()
    agg: dict[int, dict[str, Decimal]] = defaultdict(lambda: {"in": Decimal(0), "out": Decimal(0)})
    for r in rows:
        amt = Decimal(str(r.amount))
        if r.to_wallet_id is not None:
            agg[r.to_wallet_id]["in"] += amt
        if r.from_wallet_id is not None:
            agg[r.from_wallet_id]["out"] += amt
    return agg


def _wallet_read(w: TokenWallet, agg: dict[int, dict[str, Decimal]]) -> TokenWalletRead:
    a = agg.get(w.id, {"in": Decimal(0), "out": Decimal(0)})
    opening = Decimal(str(w.opening_balance))
    return TokenWalletRead(
        **{k: getattr(w, k) for k in (
            "id", "company_id", "name", "purpose", "address", "token_symbol", "tier",
            "allocated_amount", "burned_amount", "opening_balance", "lock_policy",
            "monthly_unlock_amount", "alloc_date", "memo", "is_active", "created_at",
        )},
        balance=opening + a["in"] - a["out"],
        in_total=a["in"],
        out_total=a["out"],
    )


@router.get("/token-wallets", response_model=list[TokenWalletRead])
async def list_wallets(
    company_id: int,
    include_inactive: bool = False,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[TokenWalletRead]:
    """업체의 토큰 지갑 목록(잔고 계산 포함)."""
    await assert_company_access(user, company_id, db)
    stmt = select(TokenWallet).where(TokenWallet.company_id == company_id)
    if not include_inactive:
        stmt = stmt.where(TokenWallet.is_active.is_(True))
    stmt = stmt.order_by(TokenWallet.tier, TokenWallet.id)
    wallets = list((await db.execute(stmt)).scalars().all())
    agg = await _balances(db, company_id)
    return [_wallet_read(w, agg) for w in wallets]


@router.post("/token-wallets", response_model=TokenWalletRead, status_code=status.HTTP_201_CREATED)
async def create_wallet(
    payload: TokenWalletCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> TokenWalletRead:
    await assert_company_access(user, payload.company_id, db)
    w = TokenWallet(**payload.model_dump(), created_by=user.id)
    db.add(w)
    await db.commit()
    await db.refresh(w)
    return _wallet_read(w, {})


@router.put("/token-wallets/{wallet_id}", response_model=TokenWalletRead)
async def update_wallet(
    wallet_id: int,
    payload: TokenWalletUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> TokenWalletRead:
    w = await db.get(TokenWallet, wallet_id)
    if w is None:
        raise HTTPException(status_code=404, detail="지갑을 찾을 수 없습니다.")
    await assert_company_access(user, w.company_id, db)
    for f, v in payload.model_dump(exclude_unset=True).items():
        setattr(w, f, v)
    await db.commit()
    await db.refresh(w)
    agg = await _balances(db, w.company_id)
    return _wallet_read(w, agg)


@router.delete("/token-wallets/{wallet_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_wallet(
    wallet_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    """지갑 삭제. 이체 이력에서 참조 중이면(무결성 보호) 대신 비활성화한다."""
    w = await db.get(TokenWallet, wallet_id)
    if w is None:
        raise HTTPException(status_code=404, detail="지갑을 찾을 수 없습니다.")
    await assert_company_access(user, w.company_id, db)
    used = (
        await db.execute(
            select(TokenTransfer.id).where(
                (TokenTransfer.from_wallet_id == wallet_id) | (TokenTransfer.to_wallet_id == wallet_id)
            ).limit(1)
        )
    ).scalar_one_or_none()
    if used is not None:
        w.is_active = False
        await db.commit()
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    await db.delete(w)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------- 이체(입출금) ----------


async def _wallet_label_map(db: AsyncSession, company_id: int) -> dict[int, str]:
    rows = (
        await db.execute(select(TokenWallet.id, TokenWallet.name).where(TokenWallet.company_id == company_id))
    ).all()
    return {r.id: r.name for r in rows}


def _transfer_read(t: TokenTransfer, labels: dict[int, str]) -> TokenTransferRead:
    return TokenTransferRead(
        id=t.id, company_id=t.company_id, token_symbol=t.token_symbol, txn_date=t.txn_date,
        from_wallet_id=t.from_wallet_id, to_wallet_id=t.to_wallet_id,
        from_external=t.from_external, to_external=t.to_external,
        amount=t.amount, reason=t.reason, tx_hash=t.tx_hash, memo=t.memo, created_at=t.created_at,
        from_label=(labels.get(t.from_wallet_id) if t.from_wallet_id else t.from_external) or "외부",
        to_label=(labels.get(t.to_wallet_id) if t.to_wallet_id else t.to_external) or "외부",
    )


@router.get("/token-transfers", response_model=list[TokenTransferRead])
async def list_transfers(
    company_id: int,
    wallet_id: int | None = None,  # 특정 지갑이 관련된(출발 또는 도착) 이체만
    start_date: str | None = None,
    end_date: str | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[TokenTransferRead]:
    """토큰 이체(입출금) 내역. 최근순."""
    await assert_company_access(user, company_id, db)
    stmt = select(TokenTransfer).where(TokenTransfer.company_id == company_id)
    if wallet_id is not None:
        stmt = stmt.where(
            (TokenTransfer.from_wallet_id == wallet_id) | (TokenTransfer.to_wallet_id == wallet_id)
        )
    if start_date:
        stmt = stmt.where(TokenTransfer.txn_date >= start_date)
    if end_date:
        stmt = stmt.where(TokenTransfer.txn_date <= end_date)
    stmt = stmt.order_by(TokenTransfer.txn_date.desc(), TokenTransfer.id.desc())
    rows = list((await db.execute(stmt)).scalars().all())
    labels = await _wallet_label_map(db, company_id)
    return [_transfer_read(t, labels) for t in rows]


@router.post("/token-transfers", response_model=TokenTransferRead, status_code=status.HTTP_201_CREATED)
async def create_transfer(
    payload: TokenTransferCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> TokenTransferRead:
    """지갑 간(또는 외부로의) 토큰 이체 등록. 사유(reason) 필수."""
    await assert_company_access(user, payload.company_id, db)
    if payload.from_wallet_id is None and not payload.from_external:
        raise HTTPException(status_code=400, detail="출발 지갑 또는 외부 출발지를 입력하세요.")
    if payload.to_wallet_id is None and not payload.to_external:
        raise HTTPException(status_code=400, detail="도착 지갑 또는 외부 도착지를 입력하세요.")
    for wid in (payload.from_wallet_id, payload.to_wallet_id):
        if wid is not None:
            w = await db.get(TokenWallet, wid)
            if w is None or w.company_id != payload.company_id:
                raise HTTPException(status_code=400, detail="지갑이 해당 업체 소속이 아닙니다.")
    t = TokenTransfer(**payload.model_dump(), created_by=user.id)
    db.add(t)
    await db.commit()
    await db.refresh(t)
    labels = await _wallet_label_map(db, t.company_id)
    return _transfer_read(t, labels)


@router.put("/token-transfers/{transfer_id}", response_model=TokenTransferRead)
async def update_transfer(
    transfer_id: int,
    payload: TokenTransferUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> TokenTransferRead:
    t = await db.get(TokenTransfer, transfer_id)
    if t is None:
        raise HTTPException(status_code=404, detail="이체 내역을 찾을 수 없습니다.")
    await assert_company_access(user, t.company_id, db)
    for f, v in payload.model_dump(exclude_unset=True).items():
        setattr(t, f, v)
    await db.commit()
    await db.refresh(t)
    labels = await _wallet_label_map(db, t.company_id)
    return _transfer_read(t, labels)


@router.delete("/token-transfers/{transfer_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_transfer(
    transfer_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    t = await db.get(TokenTransfer, transfer_id)
    if t is None:
        raise HTTPException(status_code=404, detail="이체 내역을 찾을 수 없습니다.")
    await assert_company_access(user, t.company_id, db)
    await db.delete(t)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
