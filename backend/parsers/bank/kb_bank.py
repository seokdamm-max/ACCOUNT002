"""국민은행(KB) 거래내역 파서 (xlsx).

⚠️ 헤더명 추정 — 실제 KB 다운로드 파일로 COLUMN_MAP 보정 필요.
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


class KBBankParser(BaseStatementParser):
    FILE_KIND = "xlsx"
    BANK_CODE = "KB"
    COLUMN_MAP = {
        COL_DATE: ["거래일자", "거래일시", "거래일"],
        COL_DESC: ["적요", "내용", "거래내용", "거래기록사항"],
        COL_DEBIT: ["출금액", "찾으신금액", "출금"],
        COL_CREDIT: ["입금액", "맡기신금액", "입금"],
        COL_BALANCE: ["잔액", "거래후잔액"],
    }

    def parse(self, file_path) -> list[ParsedTransaction]:
        return self._parse_table(file_path)
