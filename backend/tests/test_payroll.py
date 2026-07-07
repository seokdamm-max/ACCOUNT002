"""4대보험 계산 테스트 — DEV_SPEC §14 기대값 포함."""

from core.payroll.insurance import calculate_insurance, get_accident_rate


def test_insurance_calculation():
    """§14: 월 300만원 IT서비스 직원의 국민연금·건강보험."""
    result = calculate_insurance(3_000_000, "IT_SERVICE")
    assert result["employee"]["national_pension"] == 135_000  # 3,000,000 × 4.5%
    assert result["employee"]["health_insurance"] == 106_350  # 3,000,000 × 3.545%


def test_ltc_and_employment():
    """장기요양(건강보험 × 12.95%)·고용보험(0.9%) 검증."""
    result = calculate_insurance(3_000_000, "IT_SERVICE")
    # 장기요양: 106,350 × 0.1295 = 13,772 → 10원 단위 13,770
    assert result["employee"]["ltc_insurance"] == 13_770
    # 고용보험: 3,000,000 × 0.9% = 27,000
    assert result["employee"]["employment_ins"] == 27_000


def test_employee_total_is_sum():
    """직원 부담 total 은 4종 합."""
    ee = calculate_insurance(3_000_000, "IT_SERVICE")["employee"]
    assert ee["total"] == (
        ee["national_pension"]
        + ee["health_insurance"]
        + ee["ltc_insurance"]
        + ee["employment_ins"]
    )


def test_pension_upper_bound():
    """국민연금은 기준소득월액 상한(6,170,000)을 적용."""
    high = calculate_insurance(10_000_000, "IT_SERVICE")
    # 상한 base 6,170,000 × 4.5% = 277,650 → 10원 단위 277,650
    assert high["employee"]["national_pension"] == 277_650
    # 건강보험은 상한 없음: 10,000,000 × 3.545% = 354,500
    assert high["employee"]["health_insurance"] == 354_500


def test_employer_accident_by_industry():
    """산재보험은 업종별 요율로 사업주만 부담."""
    it = calculate_insurance(3_000_000, "IT_SERVICE")
    retail = calculate_insurance(3_000_000, "RETAIL")
    assert it["employer"]["accident_ins"] == 21_000  # 3M × 0.7%
    assert retail["employer"]["accident_ins"] == 27_000  # 3M × 0.9%
    assert get_accident_rate("UNKNOWN") == 0.007  # 기본값
