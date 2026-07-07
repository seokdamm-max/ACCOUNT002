"""전표 생성에 쓰이는 계정과목 코드 상수.

값은 database/seeds/chart_of_accounts.py 에 시드된 코드와 일치한다.
"""

# 비용
SALARY = "0801"  # 급여
WELFARE = "0811"  # 복리후생비 (사업주 부담 보험료)

# 부채
ACCRUED_PAYABLE = "0253"  # 미지급금
WITHHOLDING_PAYABLE = "0254"  # 예수금 (원천징수 공제분)

# 자산
BANK = "0103"  # 보통예금

ACCOUNT_NAMES = {
    SALARY: "급여",
    WELFARE: "복리후생비",
    ACCRUED_PAYABLE: "미지급금",
    WITHHOLDING_PAYABLE: "예수금",
    BANK: "보통예금",
}
