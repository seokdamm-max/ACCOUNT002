"""재무제표 엔드포인트 (DEV_SPEC §8-6)."""

import io
from datetime import date

from fastapi import APIRouter, Depends
from fastapi.responses import HTMLResponse, StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import accessible_company_ids, assert_company_access, get_current_user, get_db
from models import User
from schemas.report import (
    BalanceSheet,
    CashFlowStatement,
    Consolidated,
    IncomeStatement,
    PdfRequest,
)
from services import report_service

try:
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas

    HAS_REPORTLAB = True
except ImportError:  # pragma: no cover - PDF 폴백
    HAS_REPORTLAB = False

router = APIRouter()


@router.get("/income-statement", response_model=IncomeStatement)
async def income_statement(
    company_id: int,
    year: int,
    month: int | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    await assert_company_access(user, company_id, db)
    return await report_service.income_statement(db, company_id, year, month)


@router.get("/balance-sheet", response_model=BalanceSheet)
async def balance_sheet(
    company_id: int,
    as_of: date | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    await assert_company_access(user, company_id, db)
    return await report_service.balance_sheet(db, company_id, as_of or date.today())


@router.get("/cash-flow", response_model=CashFlowStatement)
async def cash_flow(
    company_id: int,
    year: int,
    month: int | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    await assert_company_access(user, company_id, db)
    return await report_service.cash_flow(db, company_id, year, month)


@router.get("/consolidated", response_model=Consolidated)
async def consolidated(
    year: int,
    month: int | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    allowed = await accessible_company_ids(user, db)
    return await report_service.consolidated(
        db, year, month, company_ids=None if allowed is None else list(allowed)
    )


def _report_lines(data: dict, report_type: str) -> tuple[str, list[tuple[str, float]]]:
    """리포트 dict → (제목, [(라벨, 금액)]) 평탄화."""
    if report_type == "income-statement":
        rows = [
            ("매출/수익 합계", data["revenue_total"]),
            ("비용 합계", data["expense_total"]),
            ("당기순이익", data["net_income"]),
        ]
        return f"손익계산서 ({data['year']}년)", rows
    if report_type == "balance-sheet":
        rows = [
            ("자산 합계", data["assets_total"]),
            ("부채 합계", data["liabilities_total"]),
            ("자본 합계", data["equity_total"]),
            ("당기순이익", data["net_income"]),
        ]
        return f"재무상태표 ({data['as_of']})", rows
    if report_type == "cash-flow":
        rows = [
            ("영업활동 현금흐름", data["operating"]["net"]),
            ("투자활동 현금흐름", data["investing"]["net"]),
            ("재무활동 현금흐름", data["financing"]["net"]),
            ("현금 순증감", data["net_change_in_cash"]),
            ("기초 현금", data["beginning_cash"]),
            ("기말 현금", data["ending_cash"]),
        ]
        return f"현금흐름표 ({data['year']}년)", rows
    rows = [
        ("매출 합계", data["revenue_total"]),
        ("비용 합계", data["expense_total"]),
        ("당기순이익(합산)", data["net_income"]),
    ]
    return f"5개 사업체 합산 ({data['year']}년)", rows


@router.post("/generate-pdf")
async def generate_pdf(
    payload: PdfRequest,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """재무제표 PDF(또는 HTML 폴백) 출력."""
    if payload.report_type in ("income-statement", "balance-sheet", "cash-flow"):
        await assert_company_access(_user, payload.company_id, db)
    if payload.report_type == "income-statement":
        data = await report_service.income_statement(
            db, payload.company_id, payload.year, payload.month
        )
    elif payload.report_type == "balance-sheet":
        data = await report_service.balance_sheet(
            db, payload.company_id, date.today()
        )
    elif payload.report_type == "cash-flow":
        data = await report_service.cash_flow(
            db, payload.company_id, payload.year, payload.month
        )
    else:
        allowed = await accessible_company_ids(_user, db)
        data = await report_service.consolidated(
            db, payload.year, payload.month, company_ids=None if allowed is None else list(allowed)
        )

    title, rows = _report_lines(data, payload.report_type)

    if HAS_REPORTLAB:
        buf = io.BytesIO()
        c = canvas.Canvas(buf, pagesize=A4)
        _, height = A4
        y = height - 80
        c.setFont("Helvetica-Bold", 16)
        c.drawString(60, y, "AccAgent Financial Report")
        c.setFont("Helvetica", 11)
        y -= 24
        c.drawString(60, y, title)
        y -= 30
        for label, amount in rows:
            c.drawString(60, y, label)
            c.drawRightString(520, y, f"{amount:,.0f} KRW")
            y -= 20
        c.showPage()
        c.save()
        buf.seek(0)
        return StreamingResponse(
            buf,
            media_type="application/pdf",
            headers={"Content-Disposition": f'inline; filename="report.pdf"'},
        )

    # HTML 폴백
    body = "".join(
        f"<tr><td>{label}</td><td style='text-align:right'>{amount:,.0f} 원</td></tr>"
        for label, amount in rows
    )
    html = (
        f"<html><head><meta charset='utf-8'><title>{title}</title></head>"
        f"<body><h2>AccAgent 재무제표</h2><h3>{title}</h3>"
        f"<table border='1' cellpadding='6'>{body}</table>"
        f"<p style='color:#888'>※ PDF 생성기 미설치 — 브라우저 인쇄로 PDF 저장하세요.</p>"
        f"</body></html>"
    )
    return HTMLResponse(content=html)
