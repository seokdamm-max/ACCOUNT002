"""급여 전표(복식부기) 자동 생성.

급여 분개 (회사·연월 단위 합계):
  차) 급여(0801)        Σ gross_pay
  차) 복리후생비(0811)  Σ 사업주부담 4대보험
  대) 예수금(0254)      Σ 직원 원천공제분(total_deduction)
  대) 미지급금(0253)    Σ (사업주부담 보험 + net_pay)
항등: 차변(Σgross + er) == 대변(total_deduction + net + er)
"""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.bookkeeping.account_codes import (
    ACCOUNT_NAMES,
    ACCRUED_PAYABLE,
    SALARY,
    WELFARE,
    WITHHOLDING_PAYABLE,
)
from models import Company, JournalEntry, JournalEntryLine, PayrollRecord

# 사업주 부담 보험 컬럼
_ER_FIELDS = (
    "national_pension_er",
    "health_insurance_er",
    "ltc_insurance_er",
    "employment_ins_er",
    "accident_ins_er",
)


def _sum(records: list[PayrollRecord], field: str) -> float:
    return float(sum(getattr(r, field) or 0 for r in records))


def build_payroll_journal_lines(records: list[PayrollRecord]) -> list[dict]:
    """급여 합계로 분개 라인 dict 목록을 만든다(차변=대변)."""
    total_gross = _sum(records, "gross_pay")
    total_deduction = _sum(records, "total_deduction")
    total_net = _sum(records, "net_pay")
    total_er = sum(_sum(records, f) for f in _ER_FIELDS)

    def line(no, code, debit, credit, desc):
        return {
            "line_no": no,
            "account_code": code,
            "account_name": ACCOUNT_NAMES[code],
            "debit": debit,
            "credit": credit,
            "description": desc,
        }

    return [
        line(1, SALARY, total_gross, 0, "급여 총지급액"),
        line(2, WELFARE, total_er, 0, "사업주 부담 4대보험"),
        line(3, WITHHOLDING_PAYABLE, 0, total_deduction, "원천징수 공제분"),
        line(4, ACCRUED_PAYABLE, 0, total_er + total_net, "미지급 급여 및 보험료"),
    ]


async def create_payroll_journal_entry(
    session: AsyncSession,
    company: Company,
    year: int,
    month: int,
    records: list[PayrollRecord],
) -> JournalEntry:
    """급여 전표 1건 생성(기간당 유일). 동일 entry_no 있으면 재사용."""
    from datetime import date

    entry_no = f"PAY-{company.id}-{year}{month:02d}"

    existing = await session.execute(
        select(JournalEntry).where(JournalEntry.entry_no == entry_no)
    )
    entry = existing.scalar_one_or_none()
    if entry is None:
        entry = JournalEntry(
            company_id=company.id,
            entry_no=entry_no,
            entry_date=date(year, month, 1),
            description=f"{year}년 {month}월 급여",
            entry_type="PAYROLL",
            source_type="PAYROLL",
            status="DRAFT",
        )
        session.add(entry)
        await session.flush()  # entry.id 확보

        for ln in build_payroll_journal_lines(records):
            session.add(JournalEntryLine(entry_id=entry.id, **ln))

    # 급여 레코드에 전표 연결
    for r in records:
        r.journal_entry_id = entry.id

    return entry
