"""환율(USD/KRW) 조회·캐시·환산. 무료 API frankfurter.dev(ECB 기준) 사용.

USDT 는 USD 로 간주. 환율은 영업일만 제공되므로 가까운 이전 영업일 환율로 보정한다.
"""

from datetime import date, timedelta

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from models import FxRate

_API = "https://api.frankfurter.dev/v1"
FALLBACK_USD_KRW = 1350.0  # API 불가·캐시 없음 시 임시값
_USD_LIKE = {"USD", "USDT"}


async def _fetch_range(start: date, end: date) -> dict[date, float]:
    """frankfurter 에서 [start,end] USD/KRW 일별 환율(영업일)."""
    url = f"{_API}/{start.isoformat()}..{end.isoformat()}?base=USD&symbols=KRW"
    async with httpx.AsyncClient(timeout=12) as c:
        r = await c.get(url)
        r.raise_for_status()
        data = r.json()
    out: dict[date, float] = {}
    for ds, rates in (data.get("rates") or {}).items():
        krw = rates.get("KRW")
        if krw:
            out[date.fromisoformat(ds)] = float(krw)
    return out


async def ensure_rates(db: AsyncSession, start: date, end: date) -> dict[date, float]:
    """[start,end] 환율을 캐시에 채우고 캐시 전체(<=end)를 dict 로 반환."""
    today = date.today()
    end = min(end, today)
    if end < start:
        start = end
    cached = {
        r.rate_date: float(r.usd_krw)
        for r in (await db.execute(select(FxRate).where(FxRate.rate_date <= end))).scalars().all()
    }
    max_cached = max(cached) if cached else None
    need = (max_cached is None) or (max_cached < end - timedelta(days=3)) or (min(cached) > start if cached else True)
    if need:
        fetch_start = start - timedelta(days=7)
        try:
            fetched = await _fetch_range(fetch_start, end)
        except Exception:  # noqa: BLE001 - 네트워크 실패 시 캐시/폴백 사용
            fetched = {}
        new = False
        for d, v in fetched.items():
            if d not in cached:
                db.add(FxRate(rate_date=d, usd_krw=v))
                cached[d] = v
                new = True
        if new:
            await db.commit()
    return cached


def rate_on(cached: dict[date, float], d: date) -> float:
    """해당일(또는 가장 가까운 이전 영업일) USD/KRW. 없으면 폴백."""
    if not cached:
        return FALLBACK_USD_KRW
    if d in cached:
        return cached[d]
    before = [k for k in cached if k <= d]
    if before:
        return cached[max(before)]
    return cached[min(cached)]


def to_krw(amount: float, currency: str, rate: float) -> float | None:
    """통화 금액을 원화로 환산. KRW=그대로, USD/USDT=×rate, 그 외=None(환산 불가)."""
    if currency == "KRW":
        return amount
    if currency in _USD_LIKE:
        return amount * rate
    return None


async def latest_rate(db: AsyncSession) -> tuple[float, date | None]:
    """최신 USD/KRW 와 그 기준일."""
    today = date.today()
    cached = await ensure_rates(db, today - timedelta(days=10), today)
    if not cached:
        return FALLBACK_USD_KRW, None
    d = max(cached)
    return cached[d], d
