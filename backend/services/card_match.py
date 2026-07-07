"""카드 승인 ↔ 통장(자금일보) 출금 매칭 로직."""

import re
from difflib import SequenceMatcher

# 통장 적요에 있으면 체크카드 후보로 보는 키워드
CARD_KEYWORDS = [
    "체크카드", "카드결제", "카드승인", "승인", "체크", "card", "check",
    "신한카드", "국민카드", "삼성카드", "롯데카드", "현대카드", "bc카드", "우리카드",
    "하나카드", "농협카드", "카드",
]

_STRIP = re.compile(r"\(주\)|㈜|주식회사|\(유\)|유한회사|\s+")


def is_card_candidate(text: str | None) -> bool:
    """적요/거래처 텍스트가 카드 결제로 보이는지."""
    if not text:
        return False
    low = text.lower()
    return any(k in low for k in CARD_KEYWORDS)


def norm(s: str | None) -> str:
    """가맹점/거래처 정규화(공백·법인표기 제거, 소문자)."""
    if not s:
        return ""
    return _STRIP.sub("", str(s)).lower()


def similarity(a: str | None, b: str | None) -> float:
    """두 가맹점명 유사도 0~1. 부분 포함이면 가점."""
    na, nb = norm(a), norm(b)
    if not na or not nb:
        return 0.0
    if na in nb or nb in na:
        return 1.0
    return SequenceMatcher(None, na, nb).ratio()


def find_match(card, fund_candidates: list, date_window: int = 1, min_sim: float = 0.3):
    """카드 승인건에 대해 가장 잘 맞는 통장 출금 후보를 찾는다.

    조건: 금액 정확히 일치 AND |날짜차| <= date_window. 후보 다수면 가맹점 유사도 최고.
    반환: (fund_txn, sim) 또는 (None, 0).
    """
    amt = float(card.amount)
    best = None
    best_sim = -1.0
    for f in fund_candidates:
        if f.matched_card_id is not None:
            continue
        if abs(float(f.amount) - amt) > 0.005:
            continue
        if abs((f.txn_date - card.usage_date).days) > date_window:
            continue
        sim = similarity(card.merchant, f.counterparty)
        # 금액·날짜가 이미 강한 조건이므로, 후보가 1개면 유사도 낮아도 채택
        if sim > best_sim:
            best_sim = sim
            best = f
    if best is None:
        return None, 0.0
    return best, max(best_sim, 0.0)
