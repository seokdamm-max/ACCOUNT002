"""통장 분류 에이전트 + 임포트 서비스 테스트 (fake client — 네트워크/DB 무관)."""

import asyncio
from datetime import date
from types import SimpleNamespace

from agents.claude.classifier_agent import TransactionClassifier
from parsers.base_parser import ParsedTransaction
from services.bank_import_service import BankImportService, transaction_journal_lines


def _text_block(t):
    return SimpleNamespace(type="text", text=t)


class FakeMessages:
    def __init__(self, text):
        self._text = text

    async def create(self, **kwargs):
        return SimpleNamespace(content=[_text_block(self._text)], stop_reason="end_turn")


class FakeClient:
    def __init__(self, text):
        self.messages = FakeMessages(text)


def _run(coro):
    return asyncio.run(coro)


# ---------- classify_one ----------
def test_classify_one_parses_json():
    payload = (
        '{"account_code":"8120","account_name":"소프트웨어이용료",'
        '"confidence":0.97,"review_required":false}'
    )
    clf = TransactionClassifier(client=FakeClient(payload))
    out = _run(
        clf.classify_one(
            description="AWS KOREA",
            amount=330000,
            is_debit=True,
            industry_type="IT_CONSULTING",
            biz_type="CORP",
        )
    )
    assert out["account_code"] == "8120"
    assert out["account_name"] == "소프트웨어이용료"
    assert out["confidence"] == 0.97
    assert out["review_required"] is False


def test_classify_one_handles_codefence():
    payload = '```json\n{"account_code":"0853","account_name":"외주용역비","confidence":0.6,"review_required":true,"review_reason":"개인 고액 출금"}\n```'
    clf = TransactionClassifier(client=FakeClient(payload))
    out = _run(
        clf.classify_one(
            description="홍길동",
            amount=1500000,
            is_debit=True,
            industry_type="IT_CONSULTING",
            biz_type="CORP",
        )
    )
    assert out["account_code"] == "0853"
    assert out["review_required"] is True
    assert "고액" in out["review_reason"]


def test_classify_one_fallback_on_bad_json():
    clf = TransactionClassifier(client=FakeClient("죄송하지만 분류할 수 없습니다"))
    out = _run(
        clf.classify_one(
            description="???",
            amount=1000,
            is_debit=True,
            industry_type="ECOMMERCE",
            biz_type="SIMPLIFIED",
        )
    )
    assert out["review_required"] is True
    assert out["confidence"] == 0.0


# ---------- _build_row / _summary (순수) ----------
def _parsed(desc, debit=0, credit=0, bal=None):
    return ParsedTransaction(
        transaction_date=date(2026, 6, 1),
        description=desc,
        debit=debit,
        credit=credit,
        balance=bal,
        raw_data={"적요": desc},
    )


def test_build_row_maps_classification():
    row = BankImportService._build_row(
        1,
        "KB",
        "123-456",
        _parsed("AWS KOREA", debit=330000, bal=5000000),
        {
            "account_code": "8120",
            "account_name": "소프트웨어이용료",
            "confidence": 0.97,
            "review_required": False,
            "review_reason": "",
            "tax_note": "",
        },
        batch_id=7,
    )
    assert row["ai_account_code"] == "8120"
    assert float(row["debit"]) == 330000
    assert float(row["credit"]) == 0
    assert float(row["ai_confidence"]) == 0.97
    assert row["import_batch_id"] == 7
    assert row["is_confirmed"] is False


def test_summary_counts():
    rows = [
        BankImportService._build_row(
            1, "KB", None, _parsed("a", debit=1000),
            {"account_code": "8120", "confidence": 0.97}, 1,
        ),
        BankImportService._build_row(
            1, "KB", None, _parsed("b", debit=2000),
            {"account_code": "0853", "confidence": 0.5, "review_required": True}, 1,
        ),
        BankImportService._build_row(
            1, "KB", None, _parsed("c", debit=3000),
            {"account_code": "", "confidence": 0.0, "review_required": True}, 1,
        ),
    ]
    s = BankImportService._summary(rows)
    assert s["total"] == 3
    assert s["auto_classified"] == 1
    assert s["review_required"] == 2
    assert s["unclassified"] == 1


# ---------- 전표 라인 빌더 ----------
def test_journal_lines_debit_balanced():
    lines = transaction_journal_lines(
        debit=330000, credit=0, account_code="8120", account_name="소프트웨어이용료"
    )
    assert sum(l["debit"] for l in lines) == sum(l["credit"] for l in lines) == 330000
    assert lines[0]["account_code"] == "8120"  # 차변 = 비용
    assert lines[1]["account_code"] == "0103"  # 대변 = 보통예금


def test_journal_lines_credit_balanced():
    lines = transaction_journal_lines(
        debit=0, credit=2000000, account_code="0401", account_name="상품매출"
    )
    assert sum(l["debit"] for l in lines) == sum(l["credit"] for l in lines) == 2000000
    assert lines[0]["account_code"] == "0103"  # 차변 = 보통예금
    assert lines[1]["account_code"] == "0401"  # 대변 = 매출


# ---------- _safe_classify 폴백 ----------
class _RaisingClassifier:
    async def classify_one(self, **kwargs):
        raise RuntimeError("network down")


def test_safe_classify_fallback():
    from services.bank_import_service import _safe_classify

    out = _run(
        _safe_classify(
            _RaisingClassifier(),
            description="x",
            amount=1,
            is_debit=True,
            industry_type="IT_CONSULTING",
            biz_type="CORP",
        )
    )
    assert out["review_required"] is True
    assert out["account_code"] == ""
    assert "RuntimeError" in out["review_reason"]
