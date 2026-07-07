"""표준 계정과목 기본 데이터 (company_id=NULL 공통).

DEV_SPEC §6 에 전체 목록이 없어, 한국 중소법인 표준 계정과목을 기준으로
curated 세트를 구성한다. 스펙에 등장하는 코드(8120 소프트웨어이용료)를 포함.
업종/회사별 추가 계정은 추후 확장한다.
"""

# (account_code, account_name, account_type)
ACCOUNTS = [
    # ----- 자산 (ASSET) -----
    ("0101", "현금", "ASSET"),
    ("0103", "보통예금", "ASSET"),
    ("0108", "외상매출금", "ASSET"),
    ("0110", "받을어음", "ASSET"),
    ("0120", "미수금", "ASSET"),
    ("0135", "부가세대급금", "ASSET"),
    ("0146", "상품", "ASSET"),
    ("0150", "제품", "ASSET"),
    ("0208", "차량운반구", "ASSET"),
    ("0212", "비품", "ASSET"),
    ("0240", "소프트웨어", "ASSET"),
    # ----- 부채 (LIABILITY) -----
    ("0251", "외상매입금", "LIABILITY"),
    ("0252", "지급어음", "LIABILITY"),
    ("0253", "미지급금", "LIABILITY"),
    ("0254", "예수금", "LIABILITY"),
    ("0255", "부가세예수금", "LIABILITY"),
    ("0259", "선수금", "LIABILITY"),
    ("0260", "단기차입금", "LIABILITY"),
    ("0261", "미지급세금", "LIABILITY"),
    # ----- 자본 (EQUITY) -----
    ("0331", "자본금", "EQUITY"),
    ("0375", "이월이익잉여금", "EQUITY"),
    # ----- 수익 (REVENUE) -----
    ("0401", "상품매출", "REVENUE"),
    ("0404", "제품매출", "REVENUE"),
    ("0411", "용역매출", "REVENUE"),
    ("0901", "이자수익", "REVENUE"),
    ("0930", "잡이익", "REVENUE"),
    # ----- 비용 (EXPENSE) -----
    ("0451", "상품매출원가", "EXPENSE"),
    ("0801", "급여", "EXPENSE"),
    ("0811", "복리후생비", "EXPENSE"),
    ("0812", "여비교통비", "EXPENSE"),
    ("0813", "접대비", "EXPENSE"),
    ("0814", "통신비", "EXPENSE"),
    ("0817", "세금과공과금", "EXPENSE"),
    ("0818", "감가상각비", "EXPENSE"),
    ("0819", "임차료", "EXPENSE"),
    ("0821", "보험료", "EXPENSE"),
    ("0822", "차량유지비", "EXPENSE"),
    ("0824", "운반비", "EXPENSE"),
    ("0831", "지급수수료", "EXPENSE"),
    ("0833", "광고선전비", "EXPENSE"),
    ("0850", "외주용역비", "EXPENSE"),
    ("8120", "소프트웨어이용료", "EXPENSE"),
]


def account_rows() -> list[dict]:
    """ChartOfAccount 모델에 넣을 dict 목록 반환."""
    return [
        {
            "company_id": None,  # 전체 공통
            "account_code": code,
            "account_name": name,
            "account_type": acct_type,
            "is_system": True,
            "is_active": True,
        }
        for (code, name, acct_type) in ACCOUNTS
    ]
