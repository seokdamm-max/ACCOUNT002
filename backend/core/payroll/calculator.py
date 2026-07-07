"""통합 급여 계산기.

총지급액 → 근로소득세(+지방소득세) → 4대보험 → 공제 합계 → 실수령액.
반환 dict 의 키는 payroll_records 컬럼명과 일치하여 Task 2-2 에서 그대로 저장한다.
"""

from core.payroll.income_tax import LOCAL_INCOME_TAX_RATE, calculate_income_tax
from core.payroll.insurance import calculate_insurance

MEAL_NONTAX_LIMIT = 200_000  # 식대 월 비과세 한도 (소득세·4대보험 과세표준에서 제외)


def calculate_gross_pay(
    base_salary: float,
    meal_allowance: float = 0,
    transport_allowance: float = 0,
    other_allowance: float = 0,
    overtime_pay: float = 0,
    bonus: float = 0,
) -> float:
    """월 총지급액(기본급 + 수당 + 초과근무 + 상여)."""
    return (
        base_salary
        + meal_allowance
        + transport_allowance
        + other_allowance
        + overtime_pay
        + bonus
    )


def calculate_payroll(
    employee_like: dict,
    company_type: str = "IT_SERVICE",
    income_tax_override: int | None = None,
) -> dict:
    """직원 1명의 월 급여 내역을 계산한다.

    employee_like: base_salary(필수) + 선택 수당/overtime_pay/bonus/dependents.
    income_tax_override: 간이세액표 조회값. 주어지면 근사식 대신 사용.
    반환: payroll_records 컬럼명에 맞춘 급여 명세 dict.
    """
    gross_pay = calculate_gross_pay(
        base_salary=employee_like["base_salary"],
        meal_allowance=employee_like.get("meal_allowance", 0),
        transport_allowance=employee_like.get("transport_allowance", 0),
        other_allowance=employee_like.get("other_allowance", 0),
        overtime_pay=employee_like.get("overtime_pay", 0),
        bonus=employee_like.get("bonus", 0),
    )

    # 식대 월 20만원까지 비과세 → 소득세·4대보험 과세표준(보수월액)에서 제외
    meal = float(employee_like.get("meal_allowance", 0) or 0)
    nontax = min(meal, MEAL_NONTAX_LIMIT)
    taxable_monthly = gross_pay - nontax

    dependents = employee_like.get("dependents", 1)
    if income_tax_override is not None:
        income_tax = int(income_tax_override)  # 간이세액표 조회값 우선
    else:
        income_tax = calculate_income_tax(taxable_monthly, dependents)  # 폴백(근사식)
    local_income_tax = int(round(income_tax * LOCAL_INCOME_TAX_RATE / 10) * 10)

    ins = calculate_insurance(taxable_monthly, company_type)
    ee = ins["employee"]
    er = ins["employer"]

    total_deduction = (
        income_tax
        + local_income_tax
        + ee["national_pension"]
        + ee["health_insurance"]
        + ee["ltc_insurance"]
        + ee["employment_ins"]
    )
    net_pay = gross_pay - total_deduction

    return {
        "gross_pay": gross_pay,
        # 공제 (직원 부담)
        "income_tax": income_tax,
        "local_income_tax": local_income_tax,
        "national_pension_ee": ee["national_pension"],
        "health_insurance_ee": ee["health_insurance"],
        "ltc_insurance_ee": ee["ltc_insurance"],
        "employment_ins_ee": ee["employment_ins"],
        "total_deduction": total_deduction,
        "net_pay": net_pay,
        # 사업주 부담
        "national_pension_er": er["national_pension"],
        "health_insurance_er": er["health_insurance"],
        "ltc_insurance_er": er["ltc_insurance"],
        "employment_ins_er": er["employment_ins"],
        "accident_ins_er": er["accident_ins"],
    }
