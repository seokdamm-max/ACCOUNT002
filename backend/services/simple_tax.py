"""근로소득 간이세액표 — 엑셀 파싱 + 소득세 조회.

국세청 '근로소득 간이세액표' xlsx 구조:
  · 월급여액(천원) [이상][미만] + 공제대상가족수 1~11 → 월 소득세액
  · 값 '-' 는 0
  · 10,000천원 기준행(부양가족별 base) + 그 초과는 공식(6구간)
"""

from __future__ import annotations

import io

_MAX_DEP = 11
_BASE_THOUSAND = 10_000  # 10,000천원 = 1천만원


def _to_num(v) -> float | None:
    """'770', 770, '10,000천원' → 숫자(천원 단위). 파싱 실패 시 None."""
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).replace(",", "").replace("천원", "").strip()
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def _to_tax(v) -> int:
    """세액 셀 → 정수(원). '-'/공백/None → 0."""
    if v is None:
        return 0
    if isinstance(v, (int, float)):
        return int(round(v))
    s = str(v).replace(",", "").strip()
    if s in ("", "-"):
        return 0
    try:
        return int(round(float(s)))
    except ValueError:
        return 0


def parse_simple_tax_xlsx(data: bytes) -> dict:
    """간이세액표 xlsx 바이트 → {brackets, base_10m, row_count}.

    brackets: [(salary_min원, salary_max원, [11개 세액])...]
    base_10m: 10,000천원 기준 부양가족별 세액 [11개] (공식 base)
    """
    from openpyxl import load_workbook

    wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    # '간이세액표' 시트 우선, 없으면 활성 시트
    ws = None
    for name in wb.sheetnames:
        if "간이세액" in name:
            ws = wb[name]
            break
    if ws is None:
        ws = wb.active

    brackets: list[tuple[int, int, list[int]]] = []
    base_10m: list[int] | None = None

    for row in ws.iter_rows(values_only=True):
        if not row or len(row) < 3:
            continue
        a = _to_num(row[0])
        b = _to_num(row[1])
        taxes = [_to_tax(row[2 + i]) if 2 + i < len(row) else 0 for i in range(_MAX_DEP)]
        if a is not None and b is not None and b > a:
            # 정상 구간행 (천원 → 원)
            brackets.append((int(a * 1000), int(b * 1000), taxes))
        elif a is not None and b is None and int(a) == _BASE_THOUSAND and any(taxes):
            # 10,000천원 기준행
            base_10m = taxes

    if not brackets:
        raise ValueError("간이세액표 구간을 찾지 못했습니다. 파일 형식을 확인하세요.")
    brackets.sort(key=lambda x: x[0])
    return {"brackets": brackets, "base_10m": base_10m, "row_count": len(brackets)}


def _clamp_dep(dependents: int) -> int:
    return max(1, min(int(dependents or 1), _MAX_DEP))


def income_tax_over_10m(taxable_monthly: float, dependents: int, base_10m: list[int]) -> int:
    """월급여 10,000천원 초과분 공식(국세청 간이세액표 산식). 10원 단위 반올림."""
    d = _clamp_dep(dependents)
    base = base_10m[d - 1] if base_10m and len(base_10m) >= d else 0
    M = taxable_monthly
    over10 = M - 10_000_000  # 10,000천원 초과액
    if M <= 14_000_000:
        tax = base + (over10 * 0.98) * 0.35 + 25_000
    elif M <= 28_000_000:
        tax = base + 1_397_000 + ((M - 14_000_000) * 0.98) * 0.38
    elif M <= 30_000_000:
        tax = base + 6_610_600 + ((M - 28_000_000) * 0.98) * 0.40
    elif M <= 45_000_000:
        tax = base + 7_394_600 + (M - 30_000_000) * 0.40
    elif M <= 87_000_000:
        tax = base + 13_394_600 + (M - 45_000_000) * 0.42
    else:
        tax = base + 31_034_600 + (M - 87_000_000) * 0.45
    return int(round(tax / 10) * 10)


def lookup_income_tax(
    brackets: list[tuple[int, int, list[int]]],
    base_10m: list[int] | None,
    taxable_monthly: float,
    dependents: int,
) -> int:
    """월 과세급여(비과세 제외)·부양가족수로 간이세액표 소득세 조회."""
    d = _clamp_dep(dependents)
    M = taxable_monthly
    if M <= 0:
        return 0
    if M >= 10_000_000 and base_10m:
        return income_tax_over_10m(M, d, base_10m)
    # 구간 조회 (salary_min <= M < salary_max)
    lo, hi = 0, len(brackets)
    while lo < hi:  # 이진 탐색
        mid = (lo + hi) // 2
        if brackets[mid][0] <= M:
            lo = mid + 1
        else:
            hi = mid
    idx = lo - 1
    if 0 <= idx < len(brackets):
        smin, smax, taxes = brackets[idx]
        if smin <= M < smax:
            return taxes[d - 1]
        # M이 마지막 구간 상한 이상이고 10,000천원 미만인 경계 → 해당 구간 세액
        if M >= smax and idx == len(brackets) - 1:
            return taxes[d - 1]
    return 0  # 최저 구간 미만 → 0
