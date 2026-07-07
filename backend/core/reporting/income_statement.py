"""손익계산서 빌더 (순수).

rows: [{account_code, account_name, account_type, debit, credit}] (계정별 집계)
수익(REVENUE) = Σ(credit − debit), 비용(EXPENSE) = Σ(debit − credit).
당기순이익 = 수익 − 비용.
"""


def _line(r: dict, amount: float) -> dict:
    return {
        "account_code": r["account_code"],
        "account_name": r.get("account_name") or "",
        "amount": amount,
    }


def build_income_statement(rows: list[dict]) -> dict:
    revenue_lines: list[dict] = []
    expense_lines: list[dict] = []
    revenue_total = 0.0
    expense_total = 0.0

    for r in rows:
        debit = float(r.get("debit") or 0)
        credit = float(r.get("credit") or 0)
        t = r.get("account_type")
        if t == "REVENUE":
            amt = credit - debit
            revenue_total += amt
            revenue_lines.append(_line(r, amt))
        elif t == "EXPENSE":
            amt = debit - credit
            expense_total += amt
            expense_lines.append(_line(r, amt))

    return {
        "revenue_total": revenue_total,
        "expense_total": expense_total,
        "net_income": revenue_total - expense_total,
        "revenue_lines": revenue_lines,
        "expense_lines": expense_lines,
    }
