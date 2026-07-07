"""통장·카드 업로드 엔드포인트 (DEV_SPEC §8-3)."""

import os
import shutil
import tempfile

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
    status,
)
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import assert_company_access, get_current_user, get_db, require_roles
from models import BankTransaction, User
from parsers import PARSER_REGISTRY, get_parser
from schemas.bank_import import (
    ApplyResult,
    BatchTransaction,
    ClassifyResult,
    ConfirmRequest,
    UploadResult,
)
from services.bank_import_service import BankImportService

router = APIRouter()
_service = BankImportService()


async def _assert_batch_access(db: AsyncSession, user: User, batch_id: int) -> None:
    """배치의 소속 업체 접근 권한 검사(배치의 첫 거래로 company_id 확인)."""
    cid = (
        await db.execute(
            select(BankTransaction.company_id)
            .where(BankTransaction.import_batch_id == batch_id)
            .limit(1)
        )
    ).scalar_one_or_none()
    if cid is not None:
        await assert_company_access(user, cid, db)


@router.post("/upload", response_model=UploadResult)
async def upload_statement(
    company_id: int = Form(...),
    bank_code: str = Form(...),
    account_type: str = Form("BANK"),  # BANK | CARD (현재 파서가 코드로 구분)
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> UploadResult:
    """파일 업로드 → 파싱 → AI 분류 → 저장."""
    await assert_company_access(user, company_id, db)
    if bank_code.upper() not in PARSER_REGISTRY:
        raise HTTPException(status_code=400, detail=f"지원하지 않는 코드: {bank_code}")

    kind = get_parser(bank_code).FILE_KIND
    suffix = ".xlsx" if kind == "xlsx" else ".csv"
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            shutil.copyfileobj(file.file, tmp)
            tmp_path = tmp.name
        result = await _service.import_file(
            db, company_id=company_id, bank_code=bank_code.upper(), file_path=tmp_path
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.unlink(tmp_path)

    return UploadResult(**{k: result[k] for k in UploadResult.model_fields})


@router.post("/classify", response_model=ClassifyResult)
async def classify_batch(
    batch_id: int = Form(...),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> ClassifyResult:
    """배치 미확정 거래 재분류."""
    await _assert_batch_access(db, user, batch_id)
    result = await _service.classify_batch(db, batch_id)
    return ClassifyResult(**result)


@router.get("/{batch_id}", response_model=list[BatchTransaction])
async def get_batch(
    batch_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[BankTransaction]:
    """배치 거래 목록."""
    await _assert_batch_access(db, user, batch_id)
    rows = (
        await db.execute(
            select(BankTransaction)
            .where(BankTransaction.import_batch_id == batch_id)
            .order_by(BankTransaction.id)
        )
    ).scalars().all()
    return list(rows)


@router.patch("/{tx_id}/confirm", response_model=BatchTransaction)
async def confirm_transaction(
    tx_id: int,
    payload: ConfirmRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> BankTransaction:
    """거래 분류 확정 (계정과목 지정)."""
    tx = await db.get(BankTransaction, tx_id)
    if tx is None:
        raise HTTPException(status_code=404, detail="거래를 찾을 수 없습니다.")
    await assert_company_access(user, tx.company_id, db)
    tx.confirmed_account_code = payload.account_code
    tx.is_confirmed = True
    await db.commit()
    await db.refresh(tx)
    return tx


@router.post("/{batch_id}/apply", response_model=ApplyResult)
async def apply_batch(
    batch_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> ApplyResult:
    """확정 거래를 전표로 반영."""
    await _assert_batch_access(db, user, batch_id)
    result = await _service.apply_batch(db, batch_id, created_by=user.id)
    return ApplyResult(**result)
