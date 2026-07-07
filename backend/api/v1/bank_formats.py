"""은행 양식(엑셀 컬럼 매핑) CRUD 엔드포인트."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_current_user, get_db, require_roles
from models import BankFormat, User
from schemas.bank_format import BankFormatCreate, BankFormatRead, BankFormatUpdate

router = APIRouter()


@router.get("", response_model=list[BankFormatRead])
async def list_formats(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[BankFormat]:
    """등록된 은행 양식 목록(공통 + 전체). 가져오기 선택용."""
    stmt = (
        select(BankFormat)
        .where(BankFormat.is_active.is_(True))
        .order_by(BankFormat.bank_name, BankFormat.id)
    )
    return list((await db.execute(stmt)).scalars().all())


@router.post("", response_model=BankFormatRead, status_code=status.HTTP_201_CREATED)
async def create_format(
    payload: BankFormatCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> BankFormat:
    """은행 양식 등록."""
    fmt = BankFormat(**payload.model_dump(), created_by=user.id)
    db.add(fmt)
    await db.commit()
    await db.refresh(fmt)
    return fmt


@router.put("/{format_id}", response_model=BankFormatRead)
async def update_format(
    format_id: int,
    payload: BankFormatUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> BankFormat:
    """은행 양식 수정."""
    fmt = await db.get(BankFormat, format_id)
    if fmt is None:
        raise HTTPException(status_code=404, detail="은행 양식을 찾을 수 없습니다.")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(fmt, field, value)
    await db.commit()
    await db.refresh(fmt)
    return fmt


@router.delete("/{format_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_format(
    format_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    """은행 양식 삭제."""
    fmt = await db.get(BankFormat, format_id)
    if fmt is None:
        raise HTTPException(status_code=404, detail="은행 양식을 찾을 수 없습니다.")
    await db.delete(fmt)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
