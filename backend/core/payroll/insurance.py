"""4대보험료 계산기 (2025~2026 기준) — DEV_SPEC §10-1.

금액은 10원 단위로 반올림한다(`round(x / 10) * 10`).
"""

# 보험 요율 상수
INSURANCE_RATES_2026 = {
    "NATIONAL_PENSION": {
        "employee": 0.045,  # 4.5%
        "employer": 0.045,  # 4.5%
        "min_base": 370_000,  # 최저 기준소득월액
        "max_base": 6_170_000,  # 최고 기준소득월액
    },
    "HEALTH_INSURANCE": {
        "employee": 0.03545,  # 3.545%
        "employer": 0.03545,
        "ltc_rate": 0.1295,  # 장기요양: 건강보험료 × 12.95%
    },
    "EMPLOYMENT_INSURANCE": {
        "employee": 0.009,  # 0.9%
        "employer": 0.009,  # 기본 (150인 미만 사업장)
    },
}

# 산재보험 업종별 요율 (전액 사업주 부담). DB 연동 전 기본 테이블.
ACCIDENT_RATES = {
    "IT_SERVICE": 0.007,  # IT서비스업 0.7%
    "IT_CONSULTING": 0.007,
    "RETAIL": 0.009,  # 소매업 0.9%
    "ECOMMERCE": 0.009,
}
DEFAULT_ACCIDENT_RATE = 0.007


def _round10(amount: float) -> int:
    """10원 단위 반올림."""
    return int(round(amount / 10) * 10)


def get_accident_rate(company_type: str) -> float:
    """업종 코드에 해당하는 산재보험 요율 반환(미지정 시 기본값)."""
    return ACCIDENT_RATES.get(company_type, DEFAULT_ACCIDENT_RATE)


def calculate_insurance(monthly_pay: float, company_type: str = "IT_SERVICE") -> dict:
    """4대보험료(직원 부담 + 사업주 부담)를 계산한다.

    국민연금만 기준소득월액 상·하한을 적용하고, 나머지는 월 급여 기준.
    """
    pension = INSURANCE_RATES_2026["NATIONAL_PENSION"]
    health = INSURANCE_RATES_2026["HEALTH_INSURANCE"]
    employ = INSURANCE_RATES_2026["EMPLOYMENT_INSURANCE"]

    base = min(max(monthly_pay, pension["min_base"]), pension["max_base"])

    pension_ee = _round10(base * pension["employee"])
    health_ee = _round10(monthly_pay * health["employee"])
    ltc_ee = _round10(health_ee * health["ltc_rate"])
    employ_ee = _round10(monthly_pay * employ["employee"])

    accident_er = _round10(monthly_pay * get_accident_rate(company_type))

    return {
        "employee": {
            "national_pension": pension_ee,
            "health_insurance": health_ee,
            "ltc_insurance": ltc_ee,
            "employment_ins": employ_ee,
            "total": pension_ee + health_ee + ltc_ee + employ_ee,
        },
        "employer": {
            "national_pension": pension_ee,  # 동일
            "health_insurance": health_ee,
            "ltc_insurance": ltc_ee,
            "employment_ins": _round10(monthly_pay * employ["employer"]),
            "accident_ins": accident_er,
            "total": (
                pension_ee
                + health_ee
                + ltc_ee
                + _round10(monthly_pay * employ["employer"])
                + accident_er
            ),
        },
    }
