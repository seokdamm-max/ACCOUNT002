"""근로소득 원천징수세액 계산 (간이세액표 근사).

⚠️ 근사치 구현 — DEV_SPEC §10 및 사용자 결정에 따라, 공식 NTS 간이세액표
   데이터가 확보되기 전까지 연환산 누진세 방식으로 근사한다.
   인터페이스(calculate_income_tax(monthly_pay, dependents))는 확정이며,
   공식 표 적재 시 내부 구현만 교체하면 된다.
   (4대보험·사업소득 원천세는 별도 모듈에서 스펙대로 정확히 계산.)
"""

LOCAL_INCOME_TAX_RATE = 0.10  # 지방소득세 = 소득세 × 10% (calculator 에서 사용)

# 근로소득공제 구간: (상한, 누적공제기준, 한계공제율)
_EARNED_INCOME_DEDUCTION = [
    (5_000_000, 0, 0.70),
    (15_000_000, 3_500_000, 0.40),
    (45_000_000, 7_500_000, 0.15),
    (100_000_000, 12_000_000, 0.05),
    (float("inf"), 14_750_000, 0.02),
]

# 종합소득 과세표준 세율 구간(2024 기준): (상한, 누진공제, 세율)
_TAX_BRACKETS = [
    (14_000_000, 0, 0.06),
    (50_000_000, 840_000, 0.15),
    (88_000_000, 6_240_000, 0.24),
    (150_000_000, 15_360_000, 0.35),
    (300_000_000, 37_060_000, 0.38),
    (500_000_000, 94_060_000, 0.40),
    (1_000_000_000, 174_060_000, 0.42),
    (float("inf"), 384_060_000, 0.45),
]

PERSONAL_DEDUCTION = 1_500_000  # 인적공제 1인당(본인 포함)


def _earned_income_deduction(gross_annual: float) -> float:
    """근로소득공제액."""
    prev_cap = 0
    for cap, base, rate in _EARNED_INCOME_DEDUCTION:
        if gross_annual <= cap:
            return base + (gross_annual - prev_cap) * rate
        prev_cap = cap
    return 0.0


def _progressive_tax(tax_base: float) -> float:
    """과세표준에 대한 산출세액(누진공제 방식)."""
    if tax_base <= 0:
        return 0.0
    for cap, deduction, rate in _TAX_BRACKETS:
        if tax_base <= cap:
            return tax_base * rate - deduction
    return 0.0


def _earned_income_tax_credit(computed_tax: float, gross_annual: float) -> float:
    """근로소득세액공제(한도 적용)."""
    if computed_tax <= 1_300_000:
        credit = computed_tax * 0.55
    else:
        credit = 715_000 + (computed_tax - 1_300_000) * 0.30

    # 총급여 구간별 한도
    if gross_annual <= 33_000_000:
        limit = 740_000
    elif gross_annual <= 70_000_000:
        limit = max(660_000, 740_000 - (gross_annual - 33_000_000) * 0.008)
    else:
        limit = max(500_000, 660_000 - (gross_annual - 70_000_000) * 0.5)
    return min(credit, limit)


def calculate_income_tax(monthly_pay: float, dependents: int = 1) -> int:
    """월 급여·부양가족수 기준 근로소득세 원천징수액(근사, 10원 단위).

    dependents 는 본인 포함 공제대상 가족 수(기본 1 = 본인).
    지방소득세는 포함하지 않는다(calculator 에서 ×10% 별도 계산).
    """
    gross_annual = monthly_pay * 12
    earned_income = gross_annual - _earned_income_deduction(gross_annual)
    tax_base = max(earned_income - PERSONAL_DEDUCTION * max(dependents, 1), 0)
    computed = _progressive_tax(tax_base)
    decided = max(computed - _earned_income_tax_credit(computed, gross_annual), 0)
    monthly_tax = decided / 12
    return int(round(monthly_tax / 10) * 10)
