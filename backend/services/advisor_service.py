"""AI 진단(어드바이저) 서비스.

재무·세무 데이터를 모아 (1) 결정적 규칙 기반 이상징후를 산출하고,
(2) Claude로 서술형 요약·권고를 생성한다. API 키 미설정/실패 시
규칙 기반 요약으로 graceful fallback(ai_status=RULE_BASED).
"""

import calendar
import json
from datetime import date
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from core.tax.invoice import issue_deadline
from models import Company, FundTransaction, TaxInvoice, TaxSchedule
from services import report_service


def _period(year: int, month: int | None) -> tuple[date, date]:
    if month:
        last = calendar.monthrange(year, month)[1]
        return date(year, month, 1), date(year, month, last)
    return date(year, 1, 1), date(year, 12, 31)


async def _fund_krw_balance(db: AsyncSession, company_id: int) -> Decimal:
    def s(direction: str):
        return select(func.coalesce(func.sum(FundTransaction.amount), 0)).where(
            FundTransaction.company_id == company_id,
            FundTransaction.currency == "KRW",
            FundTransaction.direction == direction,
        )
    inflow = (await db.execute(s("IN"))).scalar_one()
    outflow = (await db.execute(s("OUT"))).scalar_one()
    return Decimal(inflow or 0) - Decimal(outflow or 0)


async def _vat_payable(db: AsyncSession, company_id: int, start: date, end: date) -> Decimal:
    rows = (
        await db.execute(
            select(TaxInvoice).where(
                TaxInvoice.company_id == company_id,
                TaxInvoice.issue_date >= start,
                TaxInvoice.issue_date <= end,
                TaxInvoice.trade_type == "TAXABLE",
            )
        )
    ).scalars().all()
    output_vat = sum((Decimal(r.tax_amount) for r in rows if r.invoice_type == "ISSUE"), Decimal(0))
    input_vat = sum((Decimal(r.tax_amount) for r in rows if r.invoice_type == "RECEIVE"), Decimal(0))
    return output_vat - input_vat


async def _unissued(db: AsyncSession, company_id: int) -> tuple[int, int, int]:
    """미발행(DRAFT 매출) 건수, 발행기한 초과, 임박(7일)."""
    rows = (
        await db.execute(
            select(TaxInvoice).where(
                TaxInvoice.company_id == company_id,
                TaxInvoice.invoice_type == "ISSUE",
                TaxInvoice.status == "DRAFT",
            )
        )
    ).scalars().all()
    today = date.today()
    overdue = imminent = 0
    for inv in rows:
        days = (issue_deadline(inv.issue_date) - today).days
        if days < 0:
            overdue += 1
        elif days <= 7:
            imminent += 1
    return len(rows), overdue, imminent


async def _upcoming_schedules(db: AsyncSession, company_id: int) -> list[dict]:
    today = date.today()
    rows = (
        await db.execute(
            select(TaxSchedule).where(
                (TaxSchedule.company_id == company_id) | (TaxSchedule.company_id.is_(None)),
                TaxSchedule.status.in_(("PENDING", "OVERDUE")),
            ).order_by(TaxSchedule.due_date)
        )
    ).scalars().all()
    out = []
    for s in rows:
        days = (s.due_date - today).days
        if days <= 14:  # 지났거나 14일 이내
            out.append({"type": s.schedule_type, "due_date": s.due_date, "days_left": days})
    return out


def _build_alerts(m: dict, schedules: list[dict]) -> list[dict]:
    alerts: list[dict] = []
    if m["net_income"] < 0:
        alerts.append({"level": "WARNING", "title": "당기순손실",
                       "detail": f"순이익이 {m['net_income']:,.0f}원으로 적자입니다."})
    if m["operating_cash"] < 0:
        alerts.append({"level": "WARNING", "title": "영업활동 현금흐름 마이너스",
                       "detail": f"영업활동 현금흐름이 {m['operating_cash']:,.0f}원입니다."})
    if m["fund_krw_balance"] < 0:
        alerts.append({"level": "CRITICAL", "title": "자금(원화) 잔액 마이너스",
                       "detail": f"자금일보 원화 잔액이 {m['fund_krw_balance']:,.0f}원입니다."})
    if m["unissued_overdue"] > 0:
        alerts.append({"level": "CRITICAL", "title": "세금계산서 발행기한 초과",
                       "detail": f"발행기한이 지난 매출 세금계산서 {m['unissued_overdue']}건이 있습니다."})
    if m["unissued_imminent"] > 0:
        alerts.append({"level": "WARNING", "title": "세금계산서 발행기한 임박",
                       "detail": f"7일 이내 발행기한 매출 세금계산서 {m['unissued_imminent']}건."})
    for s in schedules:
        if s["days_left"] < 0:
            alerts.append({"level": "CRITICAL", "title": f"{s['type']} 신고기한 경과",
                           "detail": f"기한 {s['due_date']} ({-s['days_left']}일 경과)."})
        elif s["days_left"] <= 7:
            alerts.append({"level": "WARNING", "title": f"{s['type']} 신고기한 임박",
                           "detail": f"기한 {s['due_date']} (D-{s['days_left']})."})
    if m["vat_payable"] > 0:
        alerts.append({"level": "INFO", "title": "부가세 납부 예상",
                       "detail": f"기간 부가세 납부예상액 약 {m['vat_payable']:,.0f}원."})
    elif m["vat_payable"] < 0:
        alerts.append({"level": "INFO", "title": "부가세 환급 예상",
                       "detail": f"매입세액이 매출세액보다 커 약 {-m['vat_payable']:,.0f}원 환급 예상."})
    return alerts


def _rule_summary(company_name: str, year: int, month: int | None, m: dict, alerts: list[dict]) -> tuple[str, list[str]]:
    period = f"{year}년 {month}월" if month else f"{year}년"
    crit = [a for a in alerts if a["level"] == "CRITICAL"]
    warn = [a for a in alerts if a["level"] == "WARNING"]
    parts = [
        f"{company_name}의 {period} 기준 매출 {m['revenue']:,.0f}원, 순이익 {m['net_income']:,.0f}원"
        f"({'흑자' if m['net_income'] >= 0 else '적자'}), 영업현금흐름 {m['operating_cash']:,.0f}원, "
        f"자금(원화) 잔액 {m['fund_krw_balance']:,.0f}원입니다."
    ]
    if crit:
        parts.append("긴급 점검: " + ", ".join(a["title"] for a in crit) + ".")
    if warn:
        parts.append("주의: " + ", ".join(a["title"] for a in warn) + ".")
    if not crit and not warn:
        parts.append("특별한 위험 신호는 발견되지 않았습니다.")
    summary = " ".join(parts)

    recs: list[str] = []
    if m["unissued_overdue"] > 0 or m["unissued_imminent"] > 0:
        recs.append("발행기한이 임박·경과한 매출 세금계산서를 즉시 발행하세요.")
    if m["fund_krw_balance"] < 0 or m["operating_cash"] < 0:
        recs.append("자금 부족·현금흐름 악화에 대비해 매출채권 회수와 지출 시점을 조정하세요.")
    if m["net_income"] < 0:
        recs.append("적자 원인을 비용 명세에서 점검하고 고정비를 재검토하세요.")
    if m["vat_payable"] > 0:
        recs.append("부가세 납부예상액을 미리 확보하고 신고기한을 확인하세요.")
    if not recs:
        recs.append("현재 재무 상태는 안정적입니다. 정기적으로 잔액대사와 월마감을 수행하세요.")
    return summary, recs


def _ai_configured() -> bool:
    key = settings.ANTHROPIC_API_KEY
    return bool(key) and "여기에" not in key and len(key) > 20


async def _ai_narrative(company_name, year, month, m, alerts) -> tuple[str, list[str]] | None:
    """Claude로 요약·권고 생성. 실패 시 None."""
    if not _ai_configured():
        return None
    try:
        from anthropic import AsyncAnthropic

        client = AsyncAnthropic(api_key=settings.ANTHROPIC_API_KEY)
        period = f"{year}년 {month}월" if month else f"{year}년"
        alert_txt = "\n".join(f"- [{a['level']}] {a['title']}: {a.get('detail','')}" for a in alerts) or "- 없음"
        user = (
            f"다음은 {company_name}의 {period} 회계·세무 현황입니다. 한국 중소기업 회계담당자 관점에서 "
            f"진단해 주세요.\n"
            f"매출: {m['revenue']:,.0f}원\n비용: {m['expense']:,.0f}원\n순이익: {m['net_income']:,.0f}원\n"
            f"영업활동 현금흐름: {m['operating_cash']:,.0f}원\n기간 현금 순증감: {m['net_change_in_cash']:,.0f}원\n"
            f"자금(원화) 잔액: {m['fund_krw_balance']:,.0f}원\n부가세 납부예상(+)/환급(-): {m['vat_payable']:,.0f}원\n"
            f"미발행 매출 세금계산서: {m['unissued_count']}건(기한초과 {m['unissued_overdue']}건)\n"
            f"감지된 이상징후:\n{alert_txt}\n\n"
            f'반드시 아래 JSON 형식으로만 답하세요: {{"summary": "2~3문장 한국어 요약", '
            f'"recommendations": ["권고1", "권고2", "권고3"]}}'
        )
        resp = await client.messages.create(
            model="claude-opus-4-8",
            max_tokens=1024,
            system="당신은 한국 세무·회계 전문 어드바이저입니다. 간결하고 실무적으로 답합니다.",
            messages=[{"role": "user", "content": user}],
        )
        text = "".join(
            getattr(b, "text", "") for b in resp.content if getattr(b, "type", None) == "text"
        ).strip()
        if text.startswith("```"):
            text = text.strip("`")
            if text.lstrip().lower().startswith("json"):
                text = text.lstrip()[4:]
        start, endi = text.find("{"), text.rfind("}")
        data = json.loads(text[start:endi + 1])
        recs = [str(x) for x in data.get("recommendations", [])][:6]
        return str(data["summary"]), recs
    except Exception:  # noqa: BLE001
        return None


async def diagnose(db: AsyncSession, company_id: int, year: int, month: int | None = None) -> dict:
    company = await db.get(Company, company_id)
    company_name = company.name if company else f"업체 {company_id}"
    start, end = _period(year, month)

    income = await report_service.income_statement(db, company_id, year, month)
    cash = await report_service.cash_flow(db, company_id, year, month)
    fund_krw = await _fund_krw_balance(db, company_id)
    vat = await _vat_payable(db, company_id, start, end)
    un_count, un_overdue, un_imminent = await _unissued(db, company_id)
    schedules = await _upcoming_schedules(db, company_id)

    m = {
        "revenue": float(income["revenue_total"]),
        "expense": float(income["expense_total"]),
        "net_income": float(income["net_income"]),
        "operating_cash": float(cash["operating"]["net"]),
        "net_change_in_cash": float(cash["net_change_in_cash"]),
        "fund_krw_balance": float(fund_krw),
        "vat_payable": float(vat),
        "unissued_count": un_count,
        "unissued_overdue": un_overdue,
        "unissued_imminent": un_imminent,
    }
    alerts = _build_alerts(m, schedules)

    ai = await _ai_narrative(company_name, year, month, m, alerts)
    if ai is not None:
        summary, recs = ai
        ai_status = "AI"
    else:
        summary, recs = _rule_summary(company_name, year, month, m, alerts)
        ai_status = "RULE_BASED"

    return {
        "company_id": company_id,
        "company_name": company_name,
        "year": year,
        "month": month,
        "ai_status": ai_status,
        "summary": summary,
        "metrics": {k: m[k] for k in (
            "revenue", "expense", "net_income", "operating_cash", "net_change_in_cash",
            "fund_krw_balance", "vat_payable", "unissued_count", "unissued_overdue",
        )},
        "alerts": alerts,
        "recommendations": recs,
    }
