"""재무제표 빌더 테스트 (순수)."""

from core.reporting.balance_sheet import build_balance_sheet
from core.reporting.cash_flow import build_cash_flow
from core.reporting.income_statement import build_income_statement

# 합성 집계: 매출 1,000,000 / 비용 300,000 / 보통예금 +700,000
ROWS = [
    {"account_code": "0401", "account_name": "상품매출", "account_type": "REVENUE", "debit": 0, "credit": 1_000_000},
    {"account_code": "0801", "account_name": "급여", "account_type": "EXPENSE", "debit": 300_000, "credit": 0},
    {"account_code": "0103", "account_name": "보통예금", "account_type": "ASSET", "debit": 1_000_000, "credit": 300_000},
]


def test_income_statement():
    s = build_income_statement(ROWS)
    assert s["revenue_total"] == 1_000_000
    assert s["expense_total"] == 300_000
    assert s["net_income"] == 700_000
    assert len(s["revenue_lines"]) == 1
    assert len(s["expense_lines"]) == 1


def test_balance_sheet_balanced():
    net = build_income_statement(ROWS)["net_income"]
    bs = build_balance_sheet(ROWS, net)
    # 자산 700,000 = 부채 0 + 자본(0 + 당기순이익 700,000)
    assert bs["assets_total"] == 700_000
    assert bs["liabilities_total"] == 0
    assert bs["equity_total"] == 700_000
    assert bs["balanced"] is True


def test_balance_sheet_with_liability():
    rows = ROWS + [
        {"account_code": "0253", "account_name": "미지급금", "account_type": "LIABILITY", "debit": 0, "credit": 200_000},
        {"account_code": "0103", "account_name": "보통예금", "account_type": "ASSET", "debit": 200_000, "credit": 0},
    ]
    net = build_income_statement(rows)["net_income"]
    bs = build_balance_sheet(rows, net)
    # 자산 900,000 = 부채 200,000 + 자본 700,000
    assert bs["assets_total"] == 900_000
    assert bs["liabilities_total"] == 200_000
    assert bs["balanced"] is True


def test_cash_flow():
    cf = build_cash_flow(ROWS)
    assert cf["cash_inflow"] == 1_000_000
    assert cf["cash_outflow"] == 300_000
    assert cf["net_cash_flow"] == 700_000
