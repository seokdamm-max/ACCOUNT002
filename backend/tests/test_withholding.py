"""사업소득 원천세 테스트 — DEV_SPEC §14 기대값."""

from core.tax.withholding import calculate_business_income_withholding


def test_business_income_withholding():
    """§14: 100만원 사업소득의 3.3% 원천징수."""
    result = calculate_business_income_withholding(1_000_000)
    assert result["income_tax"] == 30_000  # 1,000,000 × 3%
    assert result["local_income_tax"] == 3_000  # 30,000 × 10%
    assert result["total_withholding"] == 33_000
    assert result["net_amount"] == 967_000
    assert result["withholding_rate"] == 3.3
