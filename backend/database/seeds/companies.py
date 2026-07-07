"""5개 사업체 기본 데이터 (DEV_SPEC §1-2).

biz_reg_no 는 placeholder 값이다. 실제 사업자번호로 교체 필요.
"""

# code, name, biz_type, industry_type, vat_type, fiscal_year_end, biz_reg_no(placeholder), rep
COMPANIES = [
    ("C001", "㈜테크솔루션", "CORP_STOCK", "IT_CONSULTING", "GENERAL", 12, "1010000001", None),
    ("C002", "㈜디자인웍스", "CORP_STOCK", "IT_CONSULTING", "GENERAL", 12, "1010000002", None),
    ("C003", "㈜커머스플러스", "CORP_STOCK", "ECOMMERCE", "GENERAL", 12, "1010000003", None),
    ("C004", "㈜이노베이션", "CORP_STOCK", "IT_CONSULTING", "GENERAL", 12, "1010000004", None),
    ("C005", "스마트몰", "INDIVIDUAL", "ECOMMERCE", "SIMPLIFIED", 12, "1010000005", None),
]


def company_rows() -> list[dict]:
    """Company 모델에 넣을 dict 목록 반환."""
    return [
        {
            "code": code,
            "name": name,
            "biz_type": biz_type,
            "industry_type": industry_type,
            "vat_type": vat_type,
            "fiscal_year_end": fye,
            "biz_reg_no": biz_reg_no,
            "representative_name": rep,
            "is_active": True,
        }
        for (code, name, biz_type, industry_type, vat_type, fye, biz_reg_no, rep) in COMPANIES
    ]
