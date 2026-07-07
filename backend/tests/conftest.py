"""pytest 설정 — backend 루트를 import 경로에 추가 + 공용 fixture."""

import os
import sys

import pytest
from openpyxl import Workbook

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


@pytest.fixture
def sample_kb_file(tmp_path):
    """KB 은행 형식의 합성 xlsx (DEV_SPEC §14 test_kb_bank_parser 용)."""
    wb = Workbook()
    ws = wb.active
    ws.append(["■ 거래내역 조회", None, None, None, None])  # 상단 타이틀(스킵 대상)
    ws.append(["거래일자", "적요", "출금액", "입금액", "잔액"])
    ws.append(["2026-06-01", "AWS KOREA", "330,000", "0", "5,000,000"])
    ws.append(["2026-06-03", "급여이체", "0", "3,000,000", "8,000,000"])
    ws.append(["2026-06-10", "홍길동", "1,000,000", "0", "7,000,000"])
    ws.append([None, "합계", None, None, None])  # 합계 행(날짜 없음 → 스킵)
    path = tmp_path / "kb_sample.xlsx"
    wb.save(path)
    return str(path)
