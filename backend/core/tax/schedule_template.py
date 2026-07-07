"""세무신고 일정 템플릿 + 알림 레벨 (DEV_SPEC §10-3).

각 신고 의무는 조직형태(biz_type)와 과세유형(vat_type)의 조합으로 대상이 결정된다.
 - 법인세(CORP_TAX)        : 법인 계열(CORP_*)
 - 종합소득세(INCOME_TAX)  : 개인사업자(INDIVIDUAL)
 - 부가세 예정(VAT_PRELIM) : 일반과세 법인 (개인 일반과세는 예정고지 → 신고 의무 없음)
 - 부가세 확정(VAT_FINAL)  : 일반과세 전체(법인+개인)
 - 간이 부가세(VAT_SIMPLIFIED): 간이과세 (연 1회, 1/25)
 - 면세 현황신고(BIZ_STATUS) : 면세사업자 (2/10)
 - 원천세(WITHHOLDING)     : 전 사업체 공통(급여 지급 시), 매월 10일
"""

from datetime import date


def is_corporate(biz_type: str) -> bool:
    """법인 계열(CORP_*) 여부. 개인사업자(INDIVIDUAL)는 False."""
    return (biz_type or "").startswith("CORP")


# (월, 일, schedule_type, applies(biz_type, vat_type) -> bool, 설명)
TAX_SCHEDULE_TEMPLATE = [
    # ---- 부가가치세 ----
    (1, 25, "VAT_FINAL_2", lambda b, v: v == "GENERAL", "부가세 2기 확정신고"),
    (7, 25, "VAT_FINAL_1", lambda b, v: v == "GENERAL", "부가세 1기 확정신고"),
    (4, 25, "VAT_PRELIM_1", lambda b, v: v == "GENERAL" and is_corporate(b), "부가세 1기 예정신고"),
    (10, 25, "VAT_PRELIM_2", lambda b, v: v == "GENERAL" and is_corporate(b), "부가세 2기 예정신고"),
    # 간이과세: 연 1회(1/25) 확정신고
    (1, 25, "VAT_SIMPLIFIED", lambda b, v: v == "SIMPLIFIED", "간이과세 부가세 신고·납부"),
    # 면세사업자: 사업장현황신고(2/10)
    (2, 10, "BIZ_STATUS", lambda b, v: v == "EXEMPT", "면세사업자 사업장현황신고"),
    # ---- 소득 관련 ----
    (3, 31, "CORP_TAX", lambda b, v: is_corporate(b), "법인세 신고·납부"),
    (5, 31, "INCOME_TAX", lambda b, v: not is_corporate(b), "종합소득세 신고·납부"),
    # ---- 원천세 (전 사업체 공통, 매월 10일 / 대표 5개월분) ----
    (2, 10, "WITHHOLDING", lambda b, v: True, "1월분 원천세 신고·납부"),
    (3, 10, "WITHHOLDING", lambda b, v: True, "2월분 원천세 신고·납부"),
    (4, 10, "WITHHOLDING", lambda b, v: True, "3월분 원천세 신고·납부"),
    (7, 10, "WITHHOLDING", lambda b, v: True, "6월분 원천세 신고·납부"),
    (10, 10, "WITHHOLDING", lambda b, v: True, "9월분 원천세 신고·납부"),
]

ALERT_DAYS = [7, 3, 1]


def build_schedule_rows(year: int, companies: list[dict]) -> list[dict]:
    """템플릿 × 회사((biz_type, vat_type) 매칭) → TaxSchedule dict 목록.

    companies: [{"id": int, "biz_type": str, "vat_type": str}, ...]
    vat_type 누락 시 GENERAL 로 간주(하위호환).
    """
    rows: list[dict] = []
    for month, day, stype, applies, desc in TAX_SCHEDULE_TEMPLATE:
        for c in companies:
            if not applies(c["biz_type"], c.get("vat_type", "GENERAL")):
                continue
            rows.append(
                {
                    "company_id": c["id"],
                    "schedule_type": stype,
                    "tax_year": year,
                    "due_date": date(year, month, day),
                    "status": "PENDING",
                    "notes": desc,
                }
            )
    return rows


def alert_level(days_left: int) -> str | None:
    """남은 일수 → 알림 레벨(D-1/D-3/D-7). 범위 밖이면 None."""
    if days_left < 0:
        return None
    if days_left <= 1:
        return "D-1"
    if days_left <= 3:
        return "D-3"
    if days_left <= 7:
        return "D-7"
    return None
