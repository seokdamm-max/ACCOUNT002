"""원천세 계산 — DEV_SPEC §10-2.

사업소득(프리랜서) 원천징수: 소득세 3% + 지방소득세 0.3% = 3.3%.
"""


def calculate_business_income_withholding(gross_amount: float) -> dict:
    """사업소득 원천징수(프리랜서 3.3%)를 계산한다.

    소득세: 3% | 지방소득세: 소득세의 10%(=0.3%) | 합계: 3.3%.
    """
    income_tax = round(gross_amount * 0.03)
    local_income_tax = round(income_tax * 0.1)  # 소득세의 10%
    total_withholding = income_tax + local_income_tax
    net_amount = gross_amount - total_withholding

    return {
        "gross_amount": gross_amount,
        "income_tax": income_tax,
        "local_income_tax": local_income_tax,
        "total_withholding": total_withholding,
        "net_amount": net_amount,
        "withholding_rate": 3.3,
    }
