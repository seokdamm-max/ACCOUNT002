"""신한 법인카드 이용내역 파서 (xlsx).

이용금액을 출금(debit)으로 정규화. ⚠️ 헤더명 추정 — 실제 파일로 보정 필요.
"""

from parsers.base_parser import (
    COL_DATE,
    COL_DEBIT,
    COL_DESC,
    BaseStatementParser,
    ParsedTransaction,
)


class ShinhanCardParser(BaseStatementParser):
    FILE_KIND = "xlsx"
    BANK_CODE = "SHINHAN_CARD"
    AMOUNT_AS_DEBIT_KEY = "이용금액"
    COLUMN_MAP = {
        COL_DATE: ["이용일자", "거래일자", "승인일자"],
        COL_DESC: ["가맹점명", "이용가맹점", "가맹점"],
        COL_DEBIT: ["이용금액", "승인금액", "이용액", "금액"],
    }

    def parse(self, file_path) -> list[ParsedTransaction]:
        return self._parse_table(file_path)
