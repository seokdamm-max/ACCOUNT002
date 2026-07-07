"""통합 급여 계산기 테스트 (항등식·키 완전성 + income_tax sanity)."""

import pytest

from core.payroll.calculator import calculate_gross_pay, calculate_payroll
from core.payroll.income_tax import calculate_income_tax

PAYROLL_KEYS = {
    "gross_pay",
    "income_tax",
    "local_income_tax",
    "national_pension_ee",
    "health_insurance_ee",
    "ltc_insurance_ee",
    "employment_ins_ee",
    "total_deduction",
    "net_pay",
    "national_pension_er",
    "health_insurance_er",
    "ltc_insurance_er",
    "employment_ins_er",
    "accident_ins_er",
}


def test_gross_pay_sum():
    assert calculate_gross_pay(3_000_000, meal_allowance=200_000, transport_allowance=100_000) == 3_300_000


def test_payroll_keys_complete():
    """반환 dict 가 payroll_records 매핑 키를 모두 포함."""
    result = calculate_payroll({"base_salary": 3_000_000}, "IT_CONSULTING")
    assert PAYROLL_KEYS.issubset(result.keys())


def test_net_pay_identity():
    """net_pay == gross_pay − total_deduction."""
    r = calculate_payroll({"base_salary": 3_000_000, "dependents": 1}, "IT_CONSULTING")
    assert r["net_pay"] == r["gross_pay"] - r["total_deduction"]
    assert r["local_income_tax"] == pytest.approx(round(r["income_tax"] * 0.1 / 10) * 10)


def test_total_deduction_components():
    """공제 합계 = 소득세 + 지방세 + 4대보험(직원분 4종)."""
    r = calculate_payroll({"base_salary": 4_000_000}, "IT_CONSULTING")
    expected = (
        r["income_tax"]
        + r["local_income_tax"]
        + r["national_pension_ee"]
        + r["health_insurance_ee"]
        + r["ltc_insurance_ee"]
        + r["employment_ins_ee"]
    )
    assert r["total_deduction"] == expected


# ----- income_tax 근사식 sanity (정확값 아님) -----

def test_income_tax_non_negative():
    assert calculate_income_tax(1_000_000, 1) >= 0


def test_income_tax_monotonic_in_pay():
    """급여가 오르면 세액도 증가(비감소)."""
    assert calculate_income_tax(5_000_000, 1) > calculate_income_tax(2_000_000, 1)


def test_income_tax_decreases_with_dependents():
    """부양가족이 많을수록 세액 감소(비증가)."""
    assert calculate_income_tax(5_000_000, 4) <= calculate_income_tax(5_000_000, 1)
