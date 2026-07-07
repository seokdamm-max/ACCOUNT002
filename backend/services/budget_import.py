"""duco.xlsx 형식 자금 운용안 파싱 → 플랜/라인 구조.

메인 시트(KRW 월별 예산) + 우즈벡 시트(USD)를 best-effort 로 파싱한다.
반환: [{name, currency, fx_rate, carryover, periods, lines:[{kind,category,item,memo,amounts,sort_order}]}]
"""

import io
import re


def _num(v) -> float:
    if v is None:
        return 0.0
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).replace(",", "").replace("$", "").strip()
    if s in ("", "-", "–", "—"):
        return 0.0
    try:
        return float(s)
    except ValueError:
        return 0.0


def _s(v) -> str:
    return ("" if v is None else str(v)).strip()


_SKIP_ITEMS = {"총합", "예상 잔액", "총사용액", "예상잔액"}


def _parse_main(ws) -> dict | None:
    rows = [list(r) for r in ws.iter_rows(values_only=True)]
    # 헤더 행: 0=항목,1=내용,2=메모,3=총합 + 월
    header_idx = -1
    for i, r in enumerate(rows[:15]):
        if _s(r[0] if len(r) > 0 else "") == "항목" and _s(r[1] if len(r) > 1 else "") == "내용":
            header_idx = i
            break
    if header_idx < 0:
        return None

    # carryover: "2025년 이월" 셀의 오른쪽 값
    carryover = 0.0
    for r in rows[:header_idx]:
        for j, c in enumerate(r):
            if _s(c).startswith("2025") and "이월" in _s(c):
                if j + 1 < len(r):
                    carryover = _num(r[j + 1])
                break

    # 월 컬럼: 2026 = 4..15, 2027 = 17..28 (3,16 = 총합)
    months_2026 = list(range(4, 16))
    months_2027 = list(range(17, 29))
    month_cols = months_2026 + months_2027
    periods = [f"2026-{m:02d}" for m in range(1, 13)] + [f"2027-{m:02d}" for m in range(1, 13)]

    def amounts_of(r):
        return [_num(r[c]) if c < len(r) else 0.0 for c in month_cols]

    lines = []
    current_cat = None
    current_item = None  # 내용(B) 빈 연속행은 직전 내용을 상속(예: 급여 → 김덕중·맹석담)
    order = 0
    for r in rows[header_idx + 1:]:
        a = _s(r[0]) if len(r) > 0 else ""
        b = _s(r[1]) if len(r) > 1 else ""
        c = _s(r[2]) if len(r) > 2 else ""
        if a:
            current_cat = a.replace("\n", " ").strip()
            current_item = None
        if b == "입금":
            lines.append({"kind": "INCOME", "category": "입금", "item": "입금", "content": None, "memo": None, "amounts": amounts_of(r), "sort_order": order})
            order += 1
            continue
        if b in _SKIP_ITEMS:
            continue  # 총합·예상잔액·총사용액(계산값)
        if b:
            current_item = b
        eff_item = b or current_item or ""
        amts = amounts_of(r)
        if not eff_item and not c and not any(amts):
            continue  # 빈 줄
        # Excel: A=분류(category), B=항목(item), C=내용(content)
        lines.append({"kind": "EXPENSE", "category": current_cat, "item": eff_item, "content": c or None, "memo": None, "amounts": amts, "sort_order": order})
        order += 1

    return {
        "name": ws.title.replace("RAW DATA_", "").strip() or "자금 운용안",
        "currency": "KRW",
        "fx_rate": None,
        "carryover": carryover,
        "periods": periods,
        "lines": lines,
    }


_UZB_PERIOD = re.compile(r"(\d{4})\.\s*(\d{1,2})")


def _parse_uzb(ws) -> dict | None:
    rows = [list(r) for r in ws.iter_rows(values_only=True)]
    if not rows:
        return None
    # 환율
    fx = None
    for r in rows[:3]:
        for j, c in enumerate(r):
            if _s(c) == "환율" and j + 1 < len(r):
                fx = _num(r[j + 1])
    # 헤더 행: "연간 총액" 포함 행
    header_idx = -1
    for i, r in enumerate(rows[:5]):
        if any("연간" in _s(c) and "총액" in _s(c) for c in r):
            header_idx = i
            break
    if header_idx < 0:
        return None
    header = rows[header_idx]
    # 월 컬럼: "YYYY. M" 형태 셀
    month_cols, periods = [], []
    for j, c in enumerate(header):
        m = _UZB_PERIOD.search(_s(c))
        if m:
            month_cols.append(j)
            periods.append(f"{int(m.group(1))}-{int(m.group(2)):02d}")

    lines, order, cur_cat = [], 0, None
    for r in rows[header_idx + 1:]:
        cat = _s(r[1]) if len(r) > 1 else ""
        item = _s(r[2]) if len(r) > 2 else ""
        if cat:
            cur_cat = cat
        label = f"{cat} {item}"
        if ("계" in label and item == "") or "총 합" in label or "총합" in label or item.endswith("계") or cat.endswith("계"):
            continue  # 합계/소계 행
        if not item and not cat:
            continue
        amts = [_num(r[c]) if c < len(r) else 0.0 for c in month_cols]
        if not item and not any(amts):
            continue
        lines.append({"kind": "EXPENSE", "category": cur_cat, "item": item or cat, "content": None, "memo": None, "amounts": amts, "sort_order": order})
        order += 1

    return {
        "name": ws.title.strip(),
        "currency": "USD",
        "fx_rate": fx,
        "carryover": 0.0,
        "periods": periods,
        "lines": lines,
    }


def parse_workbook(data: bytes) -> list[dict]:
    from openpyxl import load_workbook

    wb = load_workbook(io.BytesIO(data), data_only=True)
    plans = []
    for name in wb.sheetnames:
        ws = wb[name]
        if name.startswith("RAW DATA") or ("항목" == _s(ws.cell(5, 1).value)):
            p = _parse_main(ws)
        elif "우즈벡" in name or "ZAMICA" in _s(ws.cell(1, 1).value):
            p = _parse_uzb(ws)
        else:
            p = None
        if p and p["lines"]:
            plans.append(p)
    return plans
