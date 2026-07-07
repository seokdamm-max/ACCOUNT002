"""우리은행 거래내역 파서 (csv).

⚠️ 헤더명 추정 — 실제 파일로 보정 필요.
"""

from parsers.base_parser import (
    COL_BALANCE,
    COL_CREDIT,
    COL_DATE,
    COL_DEBIT,
    COL_DESC,
    BaseStatementParser,
    ParsedTransaction,
)


class WooriBankParser(BaseStatementParser):
    FILE_KIND = "csv"
    BANK_CODE = "WOORI"
    COLUMN_MAP = {
        COL_DATE: ["거래일시", "거래일자", "거래일"],
        COL_DESC: ["적요", "내용", "거래내용", "기재내용"],
        COL_DEBIT: ["출금(원)", "출금액", "출금"],
        COL_CREDIT: ["입금(원)", "입금액", "입금"],
        COL_BALANCE: ["잔액(원)", "잔액", "거래후잔액"],
    }

    def parse(self, file_path) -> list[ParsedTransaction]:
        return self._parse_table(file_path)
