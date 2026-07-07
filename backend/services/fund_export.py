"""자금일보 엑셀 출력 — 일자별 시트(자금일보 양식)로 생성.

제공된 양식(자금일보_2026_06.xlsx)을 기준으로:
  · 제목/회사명/작성일·귀속일
  · 현금·보통예금 내역(원화), 외화·보통예금 내역(USD): 전일/증가/감소/당일잔액
  · 정기예적금·차입금 세부(빈 양식)
  · 입금 세부 / 출금 세부 / 외환 입금·출금 세부(자금 데이터)
거래가 있는 날짜마다 시트 1개를 만든다.
"""

import io
from collections import defaultdict
from datetime import date, timedelta

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import range_boundaries

_THIN = Side(style="thin", color="CBD5E1")
_BORDER = Border(left=_THIN, right=_THIN, top=_THIN, bottom=_THIN)
_HDR_FILL = PatternFill("solid", fgColor="F1F5F9")
_SUB_FILL = PatternFill("solid", fgColor="F8FAFC")
_BOLD = Font(bold=True)
_CENTER = Alignment(horizontal="center", vertical="center")
_RIGHT = Alignment(horizontal="right", vertical="center")
_LEFT = Alignment(horizontal="left", vertical="center")
_NUMFMT = "#,##0"
_WIDTHS = {"A": 13, "B": 24, "C": 26, "D": 14, "E": 13, "F": 14, "G": 14, "H": 16}


def _f(t) -> float:
    try:
        return float(t)
    except Exception:  # noqa: BLE001
        return 0.0


def _txt(ws, coord, val, *, bold=False, fill=None, center=False, border=True):
    c = ws[coord]
    c.value = val
    if bold:
        c.font = _BOLD
    if fill:
        c.fill = fill
    if center:
        c.alignment = _CENTER
    elif isinstance(val, str):
        c.alignment = _LEFT
    if border:
        c.border = _BORDER
    return c


def _money(ws, coord, val, *, bold=False, fill=None):
    c = ws[coord]
    c.value = round(_f(val))
    c.number_format = _NUMFMT
    c.alignment = _RIGHT
    c.border = _BORDER
    if bold:
        c.font = _BOLD
    if fill:
        c.fill = fill
    return c


def _merge_cell(ws, rng: str, value="", *, bold=False, fill=None, center=True, border=True):
    """범위 셀에 테두리/채움을 먼저 적용한 뒤 병합하고 좌상단에 값 기록."""
    minc, minr, maxc, maxr = range_boundaries(rng)
    for rr in range(minr, maxr + 1):
        for cc in range(minc, maxc + 1):
            cell = ws.cell(row=rr, column=cc)
            if border:
                cell.border = _BORDER
            if fill:
                cell.fill = fill
    top = ws.cell(row=minr, column=minc)
    top.value = value
    if bold:
        top.font = _BOLD
    top.alignment = _CENTER if center else _LEFT
    ws.merge_cells(rng)
    return top


def _balance_block(ws, r0: int, title: str, label_cash: str, label_bank: str,
                   bank: str, account: str, prev: float, inc: float, dec: float) -> int:
    """전일/증가/감소/당일잔액 표 블록을 그린다. 다음 시작행 반환."""
    _merge_cell(ws, f"A{r0}:H{r0}", title, bold=True, center=False, border=False)
    r = r0 + 1
    # 헤더
    _merge_cell(ws, f"A{r}:C{r}", "구          분", bold=True, fill=_HDR_FILL)
    for coord, t in [(f"D{r}", "전일잔액"), (f"E{r}", "증가액"), (f"F{r}", "감소액"),
                     (f"G{r}", "당일잔액"), (f"H{r}", "비   고")]:
        _txt(ws, coord, t, bold=True, fill=_HDR_FILL, center=True)
    # 현금 시재
    r += 1
    _merge_cell(ws, f"A{r}:C{r}", label_cash, center=False)
    for col in ("D", "E", "F"):
        _money(ws, f"{col}{r}", 0)
    _money(ws, f"G{r}", 0)
    _txt(ws, f"H{r}", "")
    # 보통예금
    r += 1
    _txt(ws, f"A{r}", label_bank)
    _txt(ws, f"B{r}", bank)
    _txt(ws, f"C{r}", account)
    _money(ws, f"D{r}", prev)
    _money(ws, f"E{r}", inc)
    _money(ws, f"F{r}", dec)
    cur = prev + inc - dec
    _money(ws, f"G{r}", cur)
    _txt(ws, f"H{r}", "")
    # 합계
    r += 1
    _merge_cell(ws, f"A{r}:C{r}", "합 계", bold=True, fill=_SUB_FILL, center=False)
    _money(ws, f"D{r}", prev, bold=True, fill=_SUB_FILL)
    _money(ws, f"E{r}", inc, bold=True, fill=_SUB_FILL)
    _money(ws, f"F{r}", dec, bold=True, fill=_SUB_FILL)
    _money(ws, f"G{r}", cur, bold=True, fill=_SUB_FILL)
    _txt(ws, f"H{r}", "", fill=_SUB_FILL)
    return r + 2  # 빈 줄


def _detail_block(ws, r0: int, title: str, rows: list[dict], total_label: str) -> int:
    """입금/출금 세부 표 블록. rows: [{account,counterparty,detail,amount,note}]."""
    _merge_cell(ws, f"A{r0}:H{r0}", title, bold=True, center=False, border=False)
    r = r0 + 1
    _txt(ws, f"A{r}", "계좌", bold=True, fill=_HDR_FILL, center=True)
    _txt(ws, f"B{r}", "거래처", bold=True, fill=_HDR_FILL, center=True)
    _merge_cell(ws, f"C{r}:E{r}", "내역", bold=True, fill=_HDR_FILL)
    _txt(ws, f"F{r}", "금액", bold=True, fill=_HDR_FILL, center=True)
    _txt(ws, f"G{r}", "비고", bold=True, fill=_HDR_FILL, center=True)
    _txt(ws, f"H{r}", "", fill=_HDR_FILL)
    total = 0.0
    for item in rows:
        r += 1
        _txt(ws, f"A{r}", item.get("account") or "")
        _txt(ws, f"B{r}", item.get("counterparty") or "")
        _merge_cell(ws, f"C{r}:E{r}", item.get("detail") or "", center=False)
        _money(ws, f"F{r}", item.get("amount") or 0)
        _txt(ws, f"G{r}", item.get("note") or "")
        _txt(ws, f"H{r}", "")
        total += _f(item.get("amount"))
    r += 1
    _merge_cell(ws, f"A{r}:E{r}", total_label, bold=True, fill=_SUB_FILL, center=False)
    _money(ws, f"F{r}", total, bold=True, fill=_SUB_FILL)
    _txt(ws, f"G{r}", "", fill=_SUB_FILL); _txt(ws, f"H{r}", "", fill=_SUB_FILL)
    return r + 2


def _detail_rows(ts: list[dict], currency: str, direction: str) -> list[dict]:
    out = []
    for t in ts:
        if t["currency"] == currency and t["direction"] == direction:
            out.append({
                "account": "",
                "counterparty": t.get("counterparty") or "",
                "detail": t.get("description") or t.get("category") or "",
                "amount": t.get("amount") or 0,
                "note": t.get("category") or "",
            })
    return out


def _sum(ts, currency, direction) -> float:
    return sum(_f(t["amount"]) for t in ts if t["currency"] == currency and t["direction"] == direction)


def _approval_box(ws):
    """우측 상단 결재 서명란(담당/검토/승인)."""
    lab = ws["E1"]
    lab.value = "결재"
    lab.font = _BOLD
    lab.alignment = Alignment(horizontal="right", vertical="center")
    for coord, t in (("F1", "담당"), ("G1", "검토"), ("H1", "승인")):
        _txt(ws, coord, t, bold=True, fill=_HDR_FILL, center=True)
    for coord in ("F2", "G2", "H2"):
        c = ws[coord]
        c.value = ""
        c.border = _BORDER
    ws.row_dimensions[2].height = 40


def _build_day_sheet(ws, company_name, d: date, ts: list[dict], run: dict):
    for col, w in _WIDTHS.items():
        ws.column_dimensions[col].width = w

    _approval_box(ws)

    ws.merge_cells("A2:D2")
    t = ws["A2"]; t.value = "자 금 일 보"; t.font = Font(bold=True, size=16); t.alignment = _CENTER

    ws.merge_cells("A4:B4")
    _txt(ws, "A4", company_name, bold=True, border=False)
    _txt(ws, "D4", "작성일", bold=True, border=False)
    c = ws["E4"]; c.value = d; c.number_format = "yyyy-mm-dd"; c.alignment = _LEFT
    _txt(ws, "D5", "귀속일", bold=True, border=False)
    c = ws["E5"]; c.value = d - timedelta(days=1); c.number_format = "yyyy-mm-dd"; c.alignment = _LEFT

    # 전일잔액(누적) / 당일 증감
    krw_prev = run["KRW"]
    krw_in, krw_out = _sum(ts, "KRW", "IN"), _sum(ts, "KRW", "OUT")
    usd_prev = run["USD"]
    usd_in, usd_out = _sum(ts, "USD", "IN"), _sum(ts, "USD", "OUT")

    r = 7
    r = _balance_block(ws, r, "※ 현금/보통예금 내역", "원화 현금 시재", "보통예금",
                       "", "", krw_prev, krw_in, krw_out)
    r = _balance_block(ws, r, "※ 외화/보통예금 내역", "외화 현금 시재", "보통예금",
                       "", "", usd_prev, usd_in, usd_out)

    # 입금/출금 세부
    r = _detail_block(ws, r, "※ 입금 세부 내역", _detail_rows(ts, "KRW", "IN"), "입 금 합 계")
    r = _detail_block(ws, r, "※ 출금 세부 내역", _detail_rows(ts, "KRW", "OUT"), "출 금 합 계")
    usd_in_rows = _detail_rows(ts, "USD", "IN")
    if usd_in_rows:
        r = _detail_block(ws, r, "※ 외환 입금 세부 내역", usd_in_rows, "입 금 합 계")
    r = _detail_block(ws, r, "※ 외환 출금 세부 내역", _detail_rows(ts, "USD", "OUT"), "출 금 합 계")

    # 누적 갱신(다음 날 전일잔액)
    run["KRW"] = krw_prev + krw_in - krw_out
    run["USD"] = usd_prev + usd_in - usd_out


def compute_fund_report(company_name: str, start: date, end: date,
                        txns: list[dict], opening: dict) -> dict:
    """일자별 자금일보 데이터(미리보기/엑셀 공용). 기간 start~end."""
    by_day: dict[date, list[dict]] = defaultdict(list)
    for t in txns:
        by_day[t["txn_date"]].append(t)

    run = {"KRW": _f(opening.get("KRW", 0)), "USD": _f(opening.get("USD", 0)),
           "USDT": _f(opening.get("USDT", 0))}
    days = []
    for d in sorted(by_day.keys()):
        ts = by_day[d]
        krw_in, krw_out = _sum(ts, "KRW", "IN"), _sum(ts, "KRW", "OUT")
        usd_in, usd_out = _sum(ts, "USD", "IN"), _sum(ts, "USD", "OUT")
        krw_prev, usd_prev = run["KRW"], run["USD"]
        krw_cur, usd_cur = krw_prev + krw_in - krw_out, usd_prev + usd_in - usd_out
        days.append({
            "date": d.isoformat(),
            "krw": {"prev": krw_prev, "inc": krw_in, "dec": krw_out, "cur": krw_cur},
            "usd": {"prev": usd_prev, "inc": usd_in, "dec": usd_out, "cur": usd_cur},
            "deposits_krw": _detail_rows(ts, "KRW", "IN"),
            "withdrawals_krw": _detail_rows(ts, "KRW", "OUT"),
            "deposits_usd": _detail_rows(ts, "USD", "IN"),
            "withdrawals_usd": _detail_rows(ts, "USD", "OUT"),
        })
        run["KRW"], run["USD"] = krw_cur, usd_cur
    return {"company_name": company_name, "start": start.isoformat(),
            "end": end.isoformat(), "days": days}


def build_fund_xlsx(company_name: str, start: date, end: date,
                    txns: list[dict], opening: dict) -> bytes:
    """기간(start~end) 자금일보 엑셀 생성. opening: 기간 시작 이전 누적 잔액."""
    wb = Workbook()
    wb.remove(wb.active)
    by_day: dict[date, list[dict]] = defaultdict(list)
    for t in txns:
        by_day[t["txn_date"]].append(t)

    run = {"KRW": _f(opening.get("KRW", 0)), "USD": _f(opening.get("USD", 0)),
           "USDT": _f(opening.get("USDT", 0))}
    for d in sorted(by_day.keys()):
        ws = wb.create_sheet(title=d.isoformat())
        _build_day_sheet(ws, company_name, d, by_day[d], run)

    if not wb.sheetnames:
        ws = wb.create_sheet(title="자금일보")
        ws.column_dimensions["A"].width = 40
        _txt(ws, "A2", f"{company_name} 자금일보 ({start}~{end})", bold=True, border=False)
        _txt(ws, "A4", "해당 기간에 자금 입출금 내역이 없습니다.", border=False)

    bio = io.BytesIO()
    wb.save(bio)
    bio.seek(0)
    return bio.getvalue()
