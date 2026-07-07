"""세금계산서 금액 계산 + 발행기한 헬퍼."""

from datetime import date

VAT_RATE = 0.1  # 부가가치세 10%


def compute_amounts(
    supply_amount: float, trade_type: str = "TAXABLE", tax_amount: float | None = None
) -> tuple[int, int]:
    """공급가 + 거래유형 → (세액, 합계).

    TAXABLE: 세액 = 공급가 × 10%. ZERO/EXEMPT: 세액 0.
    tax_amount 가 명시되면 그대로 사용.
    """
    supply = int(round(supply_amount))
    if tax_amount is not None:
        tax = int(round(tax_amount))
    elif trade_type == "TAXABLE":
        tax = int(round(supply * VAT_RATE))
    else:  # ZERO | EXEMPT
        tax = 0
    return tax, supply + tax


def issue_deadline(issue_date: date) -> date:
    """전자세금계산서 발행기한 = 거래월 익월 10일."""
    if issue_date.month == 12:
        return date(issue_date.year + 1, 1, 10)
    return date(issue_date.year, issue_date.month + 1, 10)
