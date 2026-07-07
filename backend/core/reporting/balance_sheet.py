"""재무상태표 빌더 (순수).

자산(ASSET) = Σ(debit − credit), 부채(LIABILITY)/자본(EQUITY) = Σ(credit − debit).
자본합계 = Σ자본계정 + 당기순이익. 항등: 자산 = 부채 + 자본합계.
"""


def _line(r: dict, amount: float) -> dict:
    return {
        "account_code": r["account_code"],
        "account_name": r.get("account_name") or "",
        "amount": amount,
    }


def build_balance_sheet(rows: list[dict], net_income: float = 0.0) -> dict:
    asset_lines: list[dict] = []
    liability_lines: list[dict] = []
    equity_lines: list[dict] = []
    assets_total = 0.0
    liabilities_total = 0.0
    equity_accounts_total = 0.0

    for r in rows:
        debit = float(r.get("debit") or 0)
        credit = float(r.get("credit") or 0)
        t = r.get("account_type")
        if t == "ASSET":
            amt = debit - credit
            assets_total += amt
            asset_lines.append(_line(r, amt))
        elif t == "LIABILITY":
            amt = credit - debit
            liabilities_total += amt
            liability_lines.append(_line(r, amt))
        elif t == "EQUITY":
            amt = credit - debit
            equity_accounts_total += amt
            equity_lines.append(_line(r, amt))

    equity_total = equity_accounts_total + net_income
    # 당기순이익을 자본 항목으로 표시
    equity_lines.append(
        {"account_code": "—", "account_name": "당기순이익", "amount": net_income}
    )

    return {
        "assets_total": assets_total,
        "liabilities_total": liabilities_total,
        "equity_total": equity_total,
        "net_income": net_income,
        "balanced": round(assets_total, 2)
        == round(liabilities_total + equity_total, 2),
        "asset_lines": asset_lines,
        "liability_lines": liability_lines,
        "equity_lines": equity_lines,
    }
