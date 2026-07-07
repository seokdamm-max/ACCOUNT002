"""고정자산/감가상각 엔드포인트."""

from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import (
    assert_company_access,
    get_current_user,
    get_db,
    require_roles,
    scoped_company_ids,
)
from core.reporting.depreciation import depreciation_for_year
from models import FixedAsset, User
from schemas.fixed_asset import (
    DepreciationRow,
    DepreciationSummary,
    FixedAssetCreate,
    FixedAssetRead,
    FixedAssetUpdate,
)

router = APIRouter()


@router.get("", response_model=list[FixedAssetRead])
async def list_assets(
    company_id: int | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[FixedAsset]:
    """고정자산 목록(권한 있는 업체로 제한)."""
    stmt = select(FixedAsset).order_by(FixedAsset.acquisition_date.desc(), FixedAsset.id.desc())
    ids = await scoped_company_ids(user, db, company_id)
    if ids is not None:
        if not ids:
            return []
        stmt = stmt.where(FixedAsset.company_id.in_(ids))
    return list((await db.execute(stmt)).scalars().all())


# /depreciation 을 /{asset_id} 보다 먼저 등록 (경로 충돌 회피)
@router.get("/depreciation", response_model=DepreciationSummary)
async def depreciation_summary(
    company_id: int,
    year: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> DepreciationSummary:
    """연도별 감가상각 명세(정액법): 당기상각비·누계·장부가액."""
    company = await assert_company_access(user, company_id, db)
    assets = (
        await db.execute(
            select(FixedAsset).where(
                FixedAsset.company_id == company_id, FixedAsset.is_active.is_(True)
            ).order_by(FixedAsset.acquisition_date, FixedAsset.id)
        )
    ).scalars().all()

    rows: list[DepreciationRow] = []
    t_cost = t_year = t_acc = t_book = Decimal(0)
    for a in assets:
        calc = depreciation_for_year(
            float(a.acquisition_cost), float(a.salvage_value or 0),
            a.useful_life_years, a.acquisition_date, year,
        )
        rows.append(
            DepreciationRow(
                asset_id=a.id,
                name=a.name,
                asset_account_code=a.asset_account_code,
                acquisition_date=a.acquisition_date,
                acquisition_cost=Decimal(a.acquisition_cost),
                salvage_value=Decimal(a.salvage_value or 0),
                useful_life_years=a.useful_life_years,
                monthly_depreciation=Decimal(str(calc["monthly_depreciation"])),
                depreciation_this_year=Decimal(str(calc["depreciation_this_year"])),
                accumulated_depreciation=Decimal(str(calc["accumulated_depreciation"])),
                book_value=Decimal(str(calc["book_value"])),
                fully_depreciated=calc["fully_depreciated"],
            )
        )
        t_cost += Decimal(a.acquisition_cost)
        t_year += Decimal(str(calc["depreciation_this_year"]))
        t_acc += Decimal(str(calc["accumulated_depreciation"]))
        t_book += Decimal(str(calc["book_value"]))

    return DepreciationSummary(
        company_id=company_id,
        company_name=company.name,
        year=year,
        rows=rows,
        total_cost=t_cost,
        total_depreciation_this_year=t_year,
        total_accumulated=t_acc,
        total_book_value=t_book,
    )


@router.post("", response_model=FixedAssetRead, status_code=status.HTTP_201_CREATED)
async def create_asset(
    payload: FixedAssetCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> FixedAsset:
    """고정자산 등록."""
    await assert_company_access(user, payload.company_id, db)
    asset = FixedAsset(**payload.model_dump(), created_by=user.id)
    db.add(asset)
    await db.commit()
    await db.refresh(asset)
    return asset


@router.put("/{asset_id}", response_model=FixedAssetRead)
async def update_asset(
    asset_id: int,
    payload: FixedAssetUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> FixedAsset:
    """고정자산 수정(처분일 입력 시 처분 처리)."""
    asset = await db.get(FixedAsset, asset_id)
    if asset is None:
        raise HTTPException(status_code=404, detail="고정자산을 찾을 수 없습니다.")
    await assert_company_access(user, asset.company_id, db)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(asset, field, value)
    await db.commit()
    await db.refresh(asset)
    return asset


@router.delete("/{asset_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_asset(
    asset_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    """고정자산 삭제."""
    asset = await db.get(FixedAsset, asset_id)
    if asset is None:
        raise HTTPException(status_code=404, detail="고정자산을 찾을 수 없습니다.")
    await assert_company_access(user, asset.company_id, db)
    await db.delete(asset)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
