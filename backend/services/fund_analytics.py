"""자금 흐름 분석 — 정기결제 발생일 전개 + 예측/런웨이 계산."""

import calendar
from datetime import date, timedelta


def _days_in_month(y: int, m: int) -> int:
    return calendar.monthrange(y, m)[1]


def _add_months(d: date, n: int) -> date:
    """월 단위 가산(말일 보정)."""
    total = (d.year * 12 + (d.month - 1)) + n
    y, m = divmod(total, 12)
    m += 1
    return date(y, m, min(d.day, _days_in_month(y, m)))


def occurrences(rule, frm: date, to: date) -> list[date]:
    """규칙이 [frm, to] 구간에 발생하는 날짜 목록(start/end_date 경계 적용)."""
    if to < frm:
        return []
    start = rule.start_date
    end = rule.end_date
    lo = max(frm, start)
    hi = to if end is None else min(to, end)
    if hi < lo:
        return []

    out: list[date] = []
    period = rule.period

    if period == "MONTHLY":
        day = rule.anchor_day or start.day
        # lo 가 속한 달부터 hi 까지 매월
        cur = date(lo.year, lo.month, 1)
        while cur <= hi:
            d = date(cur.year, cur.month, min(day, _days_in_month(cur.year, cur.month)))
            if lo <= d <= hi and d >= start:
                out.append(d)
            cur = _add_months(cur, 1)
    elif period == "WEEKLY":
        w = rule.weekday if rule.weekday is not None else start.weekday()
        d = lo
        # lo 이후 첫 해당 요일
        d += timedelta(days=(w - d.weekday()) % 7)
        while d <= hi:
            if d >= start:
                out.append(d)
            d += timedelta(days=7)
    elif period == "YEARLY":
        mm, dd = start.month, start.day
        for y in range(lo.year, hi.year + 1):
            d = date(y, mm, min(dd, _days_in_month(y, mm)))
            if lo <= d <= hi and d >= start:
                out.append(d)
    return sorted(out)


def signed(direction: str, amount: float) -> float:
    return amount if direction == "IN" else -amount


def monthly_net(rules: list, currency: str) -> float:
    """해당 통화 정기결제의 월 순증감(IN-OUT)을 월 환산 합산."""
    total = 0.0
    for r in rules:
        if r.currency != currency or not r.is_active:
            continue
        amt = float(r.amount)
        per_month = amt
        if r.period == "WEEKLY":
            per_month = amt * 52 / 12
        elif r.period == "YEARLY":
            per_month = amt / 12
        total += signed(r.direction, per_month)
    return total


def build_forecast(rules: list, currency: str, current_balance: float, horizon_months: int, today: date) -> dict:
    """예정 결제 목록 + 월별 예상 잔액 곡선 + 런웨이(개월)."""
    end = _add_months(today, horizon_months)
    active = [r for r in rules if r.is_active and r.currency == currency]

    upcoming = []
    for r in active:
        for d in occurrences(r, today, end):
            upcoming.append({
                "date": d.isoformat(),
                "name": r.name,
                "direction": r.direction,
                "amount": float(r.amount),
                "category": r.category,
                "counterparty": r.counterparty,
            })
    upcoming.sort(key=lambda x: x["date"])

    # 월별 예상 잔액 곡선(이번 달부터 horizon 까지)
    projection = []
    bal = current_balance
    for i in range(horizon_months + 1):
        m_start = date(today.year, today.month, 1) if i == 0 else _add_months(date(today.year, today.month, 1), i)
        m_end = _add_months(m_start, 1) - timedelta(days=1)
        frm = today if i == 0 else m_start
        delta = 0.0
        for r in active:
            for _d in occurrences(r, frm, m_end):
                delta += signed(r.direction, float(r.amount))
        bal += delta
        projection.append({"ym": f"{m_start.year}-{m_start.month:02d}", "balance": round(bal)})

    net = monthly_net(active, currency)  # 월 순증감
    if net >= 0:
        runway = None  # 순유입 → 무한
    else:
        runway = round(current_balance / (-net), 1) if current_balance > 0 else 0.0

    return {
        "currency": currency,
        "current_balance": round(current_balance),
        "monthly_net": round(net),
        "runway_months": runway,
        "upcoming": upcoming,
        "projection": projection,
    }
