"""현금흐름표 빌더 (순수, 직접법).

현금성 계정(현금 0101, 보통예금 0103)이 포함된 전표의 '상대계정'을
영업/투자/재무 활동으로 분류해 현금흐름을 집계한다.

counterpart_rows: [{account_code, account_name, account_type, debit, credit}]
  — 현금 전표 안의 비현금 라인을 계정별로 합산한 것.
  상대계정 기준 현금효과 = credit − debit (양수=현금 유입, 음수=유출).
  (현금이 차변↑일 때 상대계정은 대변, 현금이 대변↓일 때 상대계정은 차변이므로 성립)
"""

CASH_CODES = {"0101", "0103"}
INVESTING_CODES = {"0208", "0212", "0240"}  # 차량운반구·비품·소프트웨어
FINANCING_CODES = {"0260", "0331", "0375"}  # 단기차입금·자본금·이월이익잉여금


def classify_activity(account_code: str, account_type: str | None) -> str:
    """상대계정을 영업/투자/재무로 분류."""
    if account_code in INVESTING_CODES:
        return "INVESTING"
    if account_code in FINANCING_CODES:
        return "FINANCING"
    if account_type == "ASSET" and account_code.startswith("02"):
        return "INVESTING"  # 02xx 비유동자산
    if account_type == "EQUITY":
        return "FINANCING"
    return "OPERATING"


def _line(account_code: str, account_name: str, amount: float) -> dict:
    return {"account_code": account_code, "account_name": account_name or "", "amount": amount}


def build_cash_flow(counterpart_rows: list[dict], beginning_cash: float = 0.0) -> dict:
    buckets = {
        a: {"inflow": 0.0, "outflow": 0.0, "net": 0.0, "lines": []}
        for a in ("OPERATING", "INVESTING", "FINANCING")
    }
    for r in counterpart_rows:
        debit = float(r.get("debit") or 0)
        credit = float(r.get("credit") or 0)
        effect = credit - debit  # +유입 / −유출
        if effect == 0:
            continue
        act = classify_activity(r["account_code"], r.get("account_type"))
        b = buckets[act]
        if effect > 0:
            b["inflow"] += effect
        else:
            b["outflow"] += -effect
        b["net"] += effect
        b["lines"].append(_line(r["account_code"], r.get("account_name"), effect))

    net_change = sum(b["net"] for b in buckets.values())
    return {
        "operating": buckets["OPERATING"],
        "investing": buckets["INVESTING"],
        "financing": buckets["FINANCING"],
        "net_change_in_cash": net_change,
        "beginning_cash": beginning_cash,
        "ending_cash": beginning_cash + net_change,
    }
