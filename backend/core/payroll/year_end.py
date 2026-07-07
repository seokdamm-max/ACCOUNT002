"""연말정산 간이 정산 (순수).

기존 소득세 엔진(income_tax)의 근로소득공제·누진세율·근로소득세액공제를 재사용해
연간 총급여 기준 결정세액을 산출하고, 기납부세액(원천징수분)과 비교해
환급/추가납부를 추계한다.

⚠️ 간이 추계: 특별소득공제·신용카드공제·각종 세액공제(의료비·교육비·기부금 등)는
   사용자가 '추가 소득공제'·'추가 세액공제' 금액으로 직접 보정한다.
"""

from core.payroll.income_tax import (
    PERSONAL_DEDUCTION,
    _earned_income_deduction,
    _earned_income_tax_credit,
    _progressive_tax,
)


def settle(
    gross_annual: float,
    dependents: int,
    prepaid_tax: float,
    extra_income_deduction: float = 0.0,
    extra_tax_credit: float = 0.0,
) -> dict:
    """연말정산 정산 결과(소득세 기준)."""
    gross_annual = float(gross_annual)
    eid = _earned_income_deduction(gross_annual)
    earned_income = gross_annual - eid
    personal = PERSONAL_DEDUCTION * max(int(dependents or 1), 1)
    tax_base = max(earned_income - personal - float(extra_income_deduction or 0), 0)
    computed = _progressive_tax(tax_base)
    credit = _earned_income_tax_credit(computed, gross_annual)
    decided = max(computed - credit - float(extra_tax_credit or 0), 0)
    balance = decided - float(prepaid_tax or 0)  # +추가납부 / −환급

    def r(x: float) -> int:
        return int(round(x))

    return {
        "gross_annual": r(gross_annual),
        "earned_income_deduction": r(eid),
        "earned_income": r(earned_income),
        "personal_deduction": r(personal),
        "extra_income_deduction": r(extra_income_deduction or 0),
        "tax_base": r(tax_base),
        "computed_tax": r(computed),
        "earned_tax_credit": r(credit),
        "extra_tax_credit": r(extra_tax_credit or 0),
        "decided_tax": r(decided),
        "prepaid_tax": r(prepaid_tax or 0),
        "balance": r(balance),
        "is_refund": balance < 0,
    }
