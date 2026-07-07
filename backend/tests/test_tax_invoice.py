"""세금계산서 금액 계산 + 발행기한 단위 테스트."""

from datetime import date

from core.tax.invoice import compute_amounts, issue_deadline


def test_compute_taxable():
    tax, total = compute_amounts(1_000_000, "TAXABLE")
    assert tax == 100_000  # 10%
    assert total == 1_100_000


def test_compute_zero_exempt():
    assert compute_amounts(1_000_000, "ZERO") == (0, 1_000_000)
    assert compute_amounts(1_000_000, "EXEMPT") == (0, 1_000_000)


def test_compute_explicit_tax():
    # 명시 세액 우선
    assert compute_amounts(1_000_000, "TAXABLE", tax_amount=90_000) == (90_000, 1_090_000)


def test_compute_rounding():
    tax, total = compute_amounts(333_333, "TAXABLE")
    assert tax == 33_333
    assert total == 366_666


def test_issue_deadline_next_month_10th():
    assert issue_deadline(date(2026, 6, 15)) == date(2026, 7, 10)


def test_issue_deadline_year_rollover():
    assert issue_deadline(date(2026, 12, 20)) == date(2027, 1, 10)
