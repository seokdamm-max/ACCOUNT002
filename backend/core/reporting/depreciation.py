"""감가상각 계산 (순수, 정액법 월할).

정액법: 연 상각액 = (취득가액 − 잔존가액) / 내용연수.
월할 상각: 취득한 달부터 상각 시작(취득월 포함).
"""

from datetime import date


def _months_elapsed(acq: date, as_of: date) -> int:
    """취득월부터 as_of월까지 경과 개월(취득월 포함). as_of<취득이면 0."""
    if as_of < acq:
        return 0
    return (as_of.year - acq.year) * 12 + (as_of.month - acq.month) + 1


def depreciation_for_year(
    cost: float,
    salvage: float,
    useful_life_years: int,
    acq_date: date,
    year: int,
) -> dict:
    """해당 연도 기준 감가상각 산출(정액법 월할)."""
    cost = float(cost)
    base = cost - float(salvage or 0)
    total_months = max(int(useful_life_years) * 12, 1)
    monthly = base / total_months

    elapsed = min(_months_elapsed(acq_date, date(year, 12, 31)), total_months)
    elapsed_prev = min(_months_elapsed(acq_date, date(year - 1, 12, 31)), total_months)
    dep_this_year = max(elapsed - elapsed_prev, 0) * monthly
    accumulated = min(elapsed * monthly, base)
    book_value = cost - accumulated
    return {
        "monthly_depreciation": round(monthly, 2),
        "months_elapsed": elapsed,
        "depreciation_this_year": round(dep_this_year, 2),
        "accumulated_depreciation": round(accumulated, 2),
        "book_value": round(book_value, 2),
        "fully_depreciated": elapsed >= total_months,
    }
