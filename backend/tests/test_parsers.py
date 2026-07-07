"""은행/카드 파서 테스트 (합성 fixture — 실제 파일 무관)."""

import csv

from openpyxl import Workbook

from parsers import get_parser
from parsers.base_parser import clean_amount, parse_date
from parsers.bank.kb_bank import KBBankParser


# ---------- 헬퍼 단위 ----------
def test_clean_amount():
    assert clean_amount("1,234,560") == 1_234_560.0
    assert clean_amount("330,000원") == 330_000.0
    assert clean_amount("") == 0.0
    assert clean_amount("-") == 0.0
    assert clean_amount(5000) == 5000.0


def test_parse_date_formats():
    assert str(parse_date("2026-06-01")) == "2026-06-01"
    assert str(parse_date("2026.06.01")) == "2026-06-01"
    assert str(parse_date("2026/06/01")) == "2026-06-01"
    assert str(parse_date("20260601")) == "2026-06-01"
    assert str(parse_date("2026-06-01 14:30:00")) == "2026-06-01"
    assert parse_date("") is None
    assert parse_date("not-a-date") is None


# ---------- §14: KB 은행 ----------
def test_kb_bank_parser(sample_kb_file):
    transactions = KBBankParser().parse(sample_kb_file)
    assert len(transactions) > 0
    assert all(t.transaction_date is not None for t in transactions)
    # 합계 행(날짜 없음)은 스킵 → 3건
    assert len(transactions) == 3
    aws = transactions[0]
    assert aws.description == "AWS KOREA"
    assert aws.debit == 330_000.0
    assert aws.credit == 0.0
    assert aws.balance == 5_000_000.0


# ---------- 은행 xlsx 파서 (IBK/HANA) ----------
def _make_bank_xlsx(tmp_path, name, headers):
    wb = Workbook()
    ws = wb.active
    ws.append(headers)
    ws.append(["2026-06-02", "테스트거래", "100,000", "0", "900,000"])
    path = tmp_path / name
    wb.save(path)
    return str(path)


def test_ibk_parser(tmp_path):
    f = _make_bank_xlsx(
        tmp_path, "ibk.xlsx", ["거래일자", "적요", "출금금액", "입금금액", "거래후잔액"]
    )
    txs = get_parser("IBK").parse(f)
    assert len(txs) == 1
    assert txs[0].debit == 100_000.0
    assert txs[0].balance == 900_000.0


def test_hana_parser(tmp_path):
    f = _make_bank_xlsx(
        tmp_path, "hana.xlsx", ["거래일자", "적요", "출금액", "입금액", "잔액"]
    )
    txs = get_parser("HANA").parse(f)
    assert len(txs) == 1
    assert txs[0].transaction_date.month == 6


# ---------- 은행 csv 파서 (Shinhan/Woori) + cp949 ----------
def _write_csv(path, rows, encoding="utf-8-sig"):
    with open(path, "w", encoding=encoding, newline="") as f:
        csv.writer(f).writerows(rows)


def test_shinhan_csv_parser(tmp_path):
    p = tmp_path / "shinhan.csv"
    _write_csv(
        p,
        [
            ["거래일자", "적요", "출금(원)", "입금(원)", "잔액(원)"],
            ["2026-06-05", "네이버정산", "0", "2,000,000", "10,000,000"],
        ],
    )
    txs = get_parser("SHINHAN").parse(str(p))
    assert len(txs) == 1
    assert txs[0].credit == 2_000_000.0


def test_woori_csv_cp949_fallback(tmp_path):
    """우리은행 CSV 가 cp949 인코딩이어도 파싱된다."""
    p = tmp_path / "woori.csv"
    _write_csv(
        p,
        [
            ["거래일시", "적요", "출금(원)", "입금(원)", "잔액(원)"],
            ["2026.06.07", "카드대금", "500,000", "0", "9,500,000"],
        ],
        encoding="cp949",
    )
    txs = get_parser("WOORI").parse(str(p))
    assert len(txs) == 1
    assert txs[0].debit == 500_000.0
    assert str(txs[0].transaction_date) == "2026-06-07"


# ---------- 카드 파서 (이용금액 → debit) ----------
def test_card_parsers(tmp_path):
    for code, name in (("SHINHAN_CARD", "scard.xlsx"), ("KB_CARD", "kcard.xlsx")):
        wb = Workbook()
        ws = wb.active
        ws.append(["이용일자", "가맹점명", "이용금액"])
        ws.append(["2026-06-08", "스타벅스 강남점", "12,500"])
        path = tmp_path / name
        wb.save(path)

        txs = get_parser(code).parse(str(path))
        assert len(txs) == 1
        assert txs[0].debit == 12_500.0
        assert txs[0].credit == 0.0
        assert "스타벅스" in txs[0].description


def test_unknown_bank_code():
    import pytest

    with pytest.raises(ValueError):
        get_parser("NONEXISTENT")
