"""세무 일정 템플릿 + 알림 레벨 + Brain OS 파견 테스트."""

import asyncio
from datetime import date

from core.tax.schedule_template import (
    alert_level,
    build_schedule_rows,
    is_corporate,
)

# 조직형태 × 과세유형 매트릭스를 커버하는 5개 사업체
COMPANIES = [
    {"id": 1, "biz_type": "CORP_STOCK", "vat_type": "GENERAL"},  # 주식회사 일반과세
    {"id": 2, "biz_type": "CORP_LLC", "vat_type": "GENERAL"},  # 유한회사 일반과세
    {"id": 3, "biz_type": "INDIVIDUAL", "vat_type": "GENERAL"},  # 개인 일반과세
    {"id": 4, "biz_type": "INDIVIDUAL", "vat_type": "SIMPLIFIED"},  # 개인 간이과세
    {"id": 5, "biz_type": "INDIVIDUAL", "vat_type": "EXEMPT"},  # 개인 면세
]


def _types(rows, cid):
    return {r["schedule_type"] for r in rows if r["company_id"] == cid}


def test_is_corporate():
    assert is_corporate("CORP_STOCK")
    assert is_corporate("CORP_LLC")
    assert not is_corporate("INDIVIDUAL")


def test_build_schedule_rows_counts():
    rows = build_schedule_rows(2026, COMPANIES)
    # 법인 일반과세: 부가세 확정2 + 예정2 + 법인세 + 원천세5 = 10
    assert len([r for r in rows if r["company_id"] == 1]) == 10
    assert len([r for r in rows if r["company_id"] == 2]) == 10
    # 개인 일반과세: 부가세 확정2(예정 없음) + 종소세 + 원천세5 = 8
    assert len([r for r in rows if r["company_id"] == 3]) == 8
    # 개인 간이과세: 간이 부가세1 + 종소세 + 원천세5 = 7
    assert len([r for r in rows if r["company_id"] == 4]) == 7
    # 개인 면세: 사업장현황신고1 + 종소세 + 원천세5 = 7
    assert len([r for r in rows if r["company_id"] == 5]) == 7
    assert len(rows) == 42


def test_build_schedule_rows_by_type():
    rows = build_schedule_rows(2026, COMPANIES)
    # 법인 → 법인세 O, 종소세 X, 부가세 예정 O
    assert "CORP_TAX" in _types(rows, 1)
    assert "INCOME_TAX" not in _types(rows, 1)
    assert {"VAT_PRELIM_1", "VAT_PRELIM_2"} <= _types(rows, 1)
    # 개인 일반 → 종소세 O, 법인세 X, 부가세 예정 X(확정만)
    assert "INCOME_TAX" in _types(rows, 3)
    assert "CORP_TAX" not in _types(rows, 3)
    assert "VAT_PRELIM_1" not in _types(rows, 3)
    assert {"VAT_FINAL_1", "VAT_FINAL_2"} <= _types(rows, 3)
    # 개인 간이 → 간이 부가세만(확정 X)
    assert _types(rows, 4) >= {"VAT_SIMPLIFIED", "INCOME_TAX"}
    assert "VAT_FINAL_1" not in _types(rows, 4)
    # 개인 면세 → 사업장현황신고, 부가세 일절 없음
    assert "BIZ_STATUS" in _types(rows, 5)
    assert not any(t.startswith("VAT") for t in _types(rows, 5))


def test_build_schedule_rows_fields():
    rows = build_schedule_rows(2026, COMPANIES)
    corp_tax = next(r for r in rows if r["schedule_type"] == "CORP_TAX")
    assert corp_tax["due_date"] == date(2026, 3, 31)
    assert corp_tax["status"] == "PENDING"
    assert corp_tax["tax_year"] == 2026
    income_tax = next(r for r in rows if r["schedule_type"] == "INCOME_TAX")
    assert income_tax["due_date"] == date(2026, 5, 31)


def test_alert_level():
    assert alert_level(1) == "D-1"
    assert alert_level(0) == "D-1"
    assert alert_level(2) == "D-3"
    assert alert_level(3) == "D-3"
    assert alert_level(5) == "D-7"
    assert alert_level(7) == "D-7"
    assert alert_level(8) is None
    assert alert_level(-1) is None


# ---------- Brain OS dispatch (fake httpx) ----------
class _FakeResp:
    def __init__(self, data):
        self._data = data

    def raise_for_status(self):
        pass

    def json(self):
        return self._data


class _FakeClient:
    def __init__(self, data):
        self._data = data
        self.posted = None

    async def post(self, url, json=None, headers=None):
        self.posted = {"url": url, "json": json, "headers": headers}
        return _FakeResp(self._data)


def test_brainos_dispatch_skipped_when_unconfigured(monkeypatch):
    from agents.brainos.tax_agent import TaxAgent
    from config import settings

    monkeypatch.setattr(settings, "BRAIN_OS_API_URL", "")
    out = asyncio.run(TaxAgent().dispatch_filing({"type": "CORP_TAX"}, {"id": 1}))
    assert out["status"] == "skipped"


def test_brainos_dispatch_success(monkeypatch):
    from agents.brainos.tax_agent import TaxAgent
    from config import settings

    monkeypatch.setattr(settings, "BRAIN_OS_API_URL", "https://api.brainos.test")
    monkeypatch.setattr(settings, "BRAIN_OS_API_KEY", "valid-key")
    fake = _FakeClient({"task_id": "T-1", "accepted": True})
    out = asyncio.run(
        TaxAgent(client=fake).dispatch_filing(
            {"type": "CORP_TAX", "year": 2026}, {"id": 1, "name": "테크솔루션"}
        )
    )
    assert out["status"] == "dispatched"
    assert out["result"]["task_id"] == "T-1"
    # payload 구성 확인
    assert fake.posted["json"]["task_type"] == "TAX_FILING"
    assert fake.posted["json"]["company_data"]["company"]["id"] == 1
