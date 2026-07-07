"""급여대장 — 데이터 집계 + 엑셀(xlsx) 생성."""

import io

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from models import Employee, PayrollRecord

_THIN = Side(style="thin", color="CBD5E1")
_BORDER = Border(left=_THIN, right=_THIN, top=_THIN, bottom=_THIN)
_HDR_FILL = PatternFill("solid", fgColor="F1F5F9")
_TOT_FILL = PatternFill("solid", fgColor="FEF3C7")
_BOLD = Font(bold=True)
_CENTER = Alignment(horizontal="center", vertical="center")
_RIGHT = Alignment(horizontal="right", vertical="center")
_NUMFMT = "#,##0"

# (key, 헤더, 숫자여부)
COLUMNS: list[tuple[str, str, bool]] = [
    ("emp_no", "사번", False),
    ("name", "성명", False),
    ("department", "부서", False),
    ("position", "직급", False),
    ("base_salary", "기본급", True),
    ("meal_allowance", "식대", True),
    ("transport_allowance", "교통비", True),
    ("other_allowance", "기타수당", True),
    ("overtime_pay", "연장수당", True),
    ("bonus", "상여", True),
    ("gross_pay", "총지급액", True),
    ("income_tax", "소득세", True),
    ("local_income_tax", "지방소득세", True),
    ("national_pension_ee", "국민연금", True),
    ("health_insurance_ee", "건강보험", True),
    ("ltc_insurance_ee", "장기요양", True),
    ("employment_ins_ee", "고용보험", True),
    ("total_deduction", "공제계", True),
    ("net_pay", "실지급액", True),
]

_NUM_KEYS = [k for k, _, num in COLUMNS if num]


def _f(v) -> float:
    try:
        return float(v)
    except Exception:  # noqa: BLE001
        return 0.0


async def ledger_rows(db: AsyncSession, company_id: int, year: int, month: int) -> list[dict]:
    """급여 레코드 ⨝ 직원으로 급여대장 행(dict) 목록 생성. 사번 순."""
    stmt = (
        select(PayrollRecord, Employee)
        .join(Employee, Employee.id == PayrollRecord.employee_id)
        .where(
            PayrollRecord.company_id == company_id,
            PayrollRecord.pay_year == year,
            PayrollRecord.pay_month == month,
        )
        .order_by(Employee.emp_no, PayrollRecord.id)
    )
    rows: list[dict] = []
    for rec, emp in (await db.execute(stmt)).all():
        row = {
            "emp_no": emp.emp_no,
            "name": emp.name,
            "department": emp.department or "",
            "position": emp.position or "",
            "join_date": emp.join_date.isoformat() if emp.join_date else "",
            "resign_date": emp.resign_date.isoformat() if emp.resign_date else "",
            "paid_date": rec.paid_date.isoformat() if rec.paid_date else "",
        }
        for k in _NUM_KEYS:
            row[k] = _f(getattr(rec, k))
        rows.append(row)
    return rows


def totals(rows: list[dict]) -> dict:
    """숫자 컬럼 합계."""
    t = {k: 0.0 for k in _NUM_KEYS}
    for r in rows:
        for k in _NUM_KEYS:
            t[k] += _f(r.get(k))
    return t


def _other_allow(row: dict) -> float:
    """식대 외 제수당(교통비+기타+연장+상여) 합산."""
    return (
        _f(row.get("transport_allowance")) + _f(row.get("other_allowance"))
        + _f(row.get("overtime_pay")) + _f(row.get("bonus"))
    )


# 급여대장 컬럼 폭(양식 재현: A..N)
_LEDGER_WIDTHS = {
    "A": 12, "B": 10, "C": 11, "D": 9, "E": 9, "F": 11,
    "G": 10, "H": 10, "I": 10, "J": 11, "K": 10, "L": 9, "M": 4, "N": 7,
}


def build_payroll_ledger_xlsx(company_name: str, year: int, month: int, rows: list[dict]) -> bytes:
    """급여대장 엑셀 생성 — 세무양식(직원당 3행) 재현.

    행 구성(직원당 3행):
      1행: 사번·성명·기본급·식대·제수당 | 국민연금·건강보험·고용보험·장기요양·소득세·지방소득세
      2행: 입사일·직급 | 건강보험정산·요양보험정산·고용보험정산 | 공제합계
      3행: 퇴사일·부서 | 지급합계(F) | 차인지급액(L)
    """
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    ws = wb.active
    ws.title = f"{year}-{month:02d} 급여대장"
    center = Alignment(horizontal="center", vertical="center")
    left = Alignment(horizontal="left", vertical="center")

    def put(r, c, v, *, bold=False, align=None, num=False, fill=None):
        cell = ws.cell(row=r, column=c, value=v)
        cell.border = _BORDER
        if bold:
            cell.font = _BOLD
        if fill:
            cell.fill = fill
        if num:
            cell.number_format = _NUMFMT
            cell.alignment = _RIGHT
        elif align:
            cell.alignment = align
        return cell

    def amt(v):
        n = round(_f(v))
        return n if n else None  # 0은 빈칸(양식과 동일)

    # ── 제목/부제 ──
    ws.merge_cells("A1:N1")
    t = ws.cell(row=1, column=1, value=f"{year}년{month:02d}월분 급여대장")
    t.font = Font(bold=True, size=14)
    t.alignment = center
    paid = next((r.get("paid_date") for r in rows if r.get("paid_date")), "")
    paid_txt = f" [지급:{paid}]" if paid else ""
    ws.merge_cells("A2:E2")
    ws.cell(row=2, column=1, value=f"{company_name}    정렬: 코드순").alignment = left
    ws.merge_cells("F2:K2")
    ws.cell(row=2, column=6, value=f"[귀속:{year}년{month:02d}월]{paid_txt}").alignment = left
    ws.merge_cells("L2:M2")
    ws.cell(row=2, column=12, value="page :").alignment = _RIGHT
    ws.cell(row=2, column=14, value="1/1").alignment = center

    # ── 머리글(3~6행) ──
    for rng in ("A3:B3", "C3:F3", "G3:M3", "N3:N6", "L4:M4", "L5:M5", "L6:M6"):
        ws.merge_cells(rng)
    groups = {
        (3, 1): "인적사항", (3, 3): "기 본 급 여 및 제 수 당",
        (3, 7): "공 제  및  차 인 지 급 액", (3, 14): "영수인",
    }
    labels = {
        (4, 1): "사원번호", (4, 2): "성 명", (4, 3): "기본급", (4, 4): "식대", (4, 5): "제수당",
        (4, 7): "국민연금", (4, 8): "건강보험", (4, 9): "고용보험", (4, 10): "장기요양보험료",
        (4, 11): "소득세", (4, 12): "지방소득세",
        (5, 1): "입사일", (5, 2): "직 급", (5, 7): "건강보험정산", (5, 8): "요양보험정산",
        (5, 9): "고용보험정산", (5, 12): "공제합계",
        (6, 1): "퇴사일", (6, 2): "부 서", (6, 6): "지급합계", (6, 12): "차인지급액",
    }
    for hr in range(3, 7):
        for cc in range(1, 15):
            ws.cell(row=hr, column=cc).border = _BORDER
    for (r, c), v in {**groups, **labels}.items():
        put(r, c, v, bold=True, align=center, fill=_HDR_FILL)

    # ── 직원 블록(각 3행) ──
    r = 7
    for row in rows:
        ws.merge_cells(start_row=r, start_column=12, end_row=r, end_column=13)      # L:M 1행
        ws.merge_cells(start_row=r + 1, start_column=12, end_row=r + 1, end_column=13)
        ws.merge_cells(start_row=r + 2, start_column=12, end_row=r + 2, end_column=13)
        ws.merge_cells(start_row=r, start_column=14, end_row=r + 2, end_column=14)  # 영수인
        # 모든 셀 테두리
        for rr in (r, r + 1, r + 2):
            for cc in range(1, 15):
                ws.cell(row=rr, column=cc).border = _BORDER
        # 1행
        put(r, 1, row.get("emp_no", ""), align=center)
        put(r, 2, row.get("name", ""), align=center)
        put(r, 3, amt(row.get("base_salary")), num=True)
        put(r, 4, amt(row.get("meal_allowance")), num=True)
        put(r, 5, amt(_other_allow(row)), num=True)
        put(r, 7, amt(row.get("national_pension_ee")), num=True)
        put(r, 8, amt(row.get("health_insurance_ee")), num=True)
        put(r, 9, amt(row.get("employment_ins_ee")), num=True)
        put(r, 10, amt(row.get("ltc_insurance_ee")), num=True)
        put(r, 11, amt(row.get("income_tax")), num=True)
        put(r, 12, amt(row.get("local_income_tax")), num=True)
        # 2행
        put(r + 1, 1, row.get("join_date", ""), align=center)
        put(r + 1, 2, row.get("position", ""), align=center)
        put(r + 1, 12, amt(row.get("total_deduction")), num=True)
        # 3행
        put(r + 2, 1, row.get("resign_date", ""), align=center)
        put(r + 2, 2, row.get("department", ""), align=center)
        put(r + 2, 6, amt(row.get("gross_pay")), num=True)
        put(r + 2, 12, amt(row.get("net_pay")), num=True)
        r += 3

    # ── 합계(3행) ──
    tot = totals(rows)
    other_tot = sum(_other_allow(x) for x in rows)
    ws.merge_cells(start_row=r, start_column=1, end_row=r + 2, end_column=2)
    ws.merge_cells(start_row=r, start_column=14, end_row=r + 2, end_column=14)
    for rr in (r, r + 1, r + 2):
        ws.merge_cells(start_row=rr, start_column=12, end_row=rr, end_column=13)
        for cc in range(1, 15):
            cell = ws.cell(row=rr, column=cc)
            cell.border = _BORDER
            cell.fill = _TOT_FILL
    put(r, 1, f"합계({len(rows)}명)", bold=True, align=center, fill=_TOT_FILL)
    put(r, 3, amt(tot["base_salary"]), num=True, bold=True, fill=_TOT_FILL)
    put(r, 4, amt(tot["meal_allowance"]), num=True, bold=True, fill=_TOT_FILL)
    put(r, 5, amt(other_tot), num=True, bold=True, fill=_TOT_FILL)
    put(r, 7, amt(tot["national_pension_ee"]), num=True, bold=True, fill=_TOT_FILL)
    put(r, 8, amt(tot["health_insurance_ee"]), num=True, bold=True, fill=_TOT_FILL)
    put(r, 9, amt(tot["employment_ins_ee"]), num=True, bold=True, fill=_TOT_FILL)
    put(r, 10, amt(tot["ltc_insurance_ee"]), num=True, bold=True, fill=_TOT_FILL)
    put(r, 11, amt(tot["income_tax"]), num=True, bold=True, fill=_TOT_FILL)
    put(r, 12, amt(tot["local_income_tax"]), num=True, bold=True, fill=_TOT_FILL)
    put(r + 1, 12, amt(tot["total_deduction"]), num=True, bold=True, fill=_TOT_FILL)
    put(r + 2, 6, amt(tot["gross_pay"]), num=True, bold=True, fill=_TOT_FILL)
    put(r + 2, 12, amt(tot["net_pay"]), num=True, bold=True, fill=_TOT_FILL)

    for col, w in _LEDGER_WIDTHS.items():
        ws.column_dimensions[col].width = w

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
