"""팝빌(Popbill) 홈택스 전자세금계산서 수집 연동.

흐름: requestJob(수집요청) → getJobState(상태확인) → search(목록조회) → TaxInvoice 매핑/적재.
LinkID·SecretKey 미설정 시 configured()=False 로 안전하게 동작(UI에서 안내).

⚠️ 실제 수집을 위해서는 (1) 팝빌 가입 + 연동 LinkID/SecretKey, (2) 해당 사업자번호의
   홈택스 수집 등록(홈택스 ID/PW 또는 공동인증서)이 팝빌에 사전 등록되어 있어야 한다.
"""

from datetime import date
from decimal import Decimal

from config import settings

_service = None

_TAX_TYPE = {"과세": "TAXABLE", "영세": "ZERO", "면세": "EXEMPT"}


def configured() -> bool:
    return bool(settings.POPBILL_LINK_ID and settings.POPBILL_SECRET_KEY)


def _svc():
    global _service
    if _service is None:
        from popbill import HTTaxinvoiceService

        s = HTTaxinvoiceService(settings.POPBILL_LINK_ID, settings.POPBILL_SECRET_KEY)
        s.IsTest = settings.POPBILL_IS_TEST
        s.IPRestrictOnOff = True
        s.UseStaticIP = False
        s.UseLocalTimeYN = True
        _service = s
    return _service


def _corp(biz_reg_no: str) -> str:
    return "".join(ch for ch in (biz_reg_no or "") if ch.isdigit())


def request_job(biz_reg_no: str, sell_buy: str, date_type: str, sdate: str, edate: str) -> str:
    """수집 작업 요청 → JobID. sell_buy: SELL|BUY, date_type: W(작성)|I(발행)|T(거래)."""
    return _svc().requestJob(_corp(biz_reg_no), sell_buy, date_type, sdate, edate)


def get_job_state(biz_reg_no: str, job_id: str) -> dict:
    """수집 작업 상태. {jobState, errorCode, count, ...}."""
    st = _svc().getJobState(_corp(biz_reg_no), job_id)
    return {
        "jobState": getattr(st, "jobState", None),       # 1=대기,2=진행,3=완료
        "errorCode": getattr(st, "errorCode", 0),
        "errorReason": getattr(st, "errorReason", ""),
        "count": getattr(st, "count", 0),
    }


def search_collected(biz_reg_no: str, job_id: str) -> list:
    """수집 결과 목록(여러 페이지 합산)."""
    corp = _corp(biz_reg_no)
    items: list = []
    page = 1
    while True:
        res = _svc().search(
            corp, job_id,
            ["N", "M", "Z"],   # Type: 일반/수정/영세
            ["T", "N", "Z"],   # TaxType: 과세/면세/영세
            ["R", "C"],        # PurposeType: 영수/청구
            "S", "0", "", page, 99, "D",
        )
        lst = getattr(res, "list", None) or []
        items.extend(lst)
        total = int(getattr(res, "total", 0) or 0)
        per = int(getattr(res, "perPage", 99) or 99)
        if page * per >= total or not lst:
            break
        page += 1
    return items


def map_item(item, sell_buy: str) -> dict:
    """팝빌 수집 항목 → TaxInvoice 필드 dict."""
    def g(k, d=None):
        return getattr(item, k, d)

    tt = _TAX_TYPE.get(str(g("taxType", "") or ""), "TAXABLE")
    if sell_buy == "SELL":
        cp_no, cp_name, inv_type = g("invoiceeCorpNum"), g("invoiceeCorpName"), "ISSUE"
    else:
        cp_no, cp_name, inv_type = g("invoicerCorpNum"), g("invoicerCorpName"), "RECEIVE"

    wd = str(g("writeDate", "") or "")
    issue_date = None
    if len(wd) == 8 and wd.isdigit():
        issue_date = date(int(wd[:4]), int(wd[4:6]), int(wd[6:8]))

    supply = Decimal(str(g("supplyCostTotal", 0) or 0))
    tax = Decimal(str(g("taxTotal", 0) or 0))
    return {
        "invoice_no": (str(g("ntsconfirmNum", "") or "") or None),
        "invoice_type": inv_type,
        "trade_type": tt,
        "issue_date": issue_date,
        "supply_amount": supply,
        "tax_amount": tax,
        "total_amount": supply + tax,
        "counterpart_biz_no": ((cp_no or "")[:10] or None),
        "counterpart_name": (cp_name or None),
    }
