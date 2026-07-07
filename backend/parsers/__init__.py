"""은행/카드 명세서 파서 패키지 + 레지스트리."""

from parsers.base_parser import BaseStatementParser, ParsedTransaction
from parsers.bank.hana_bank import HanaBankParser
from parsers.bank.ibk_bank import IBKBankParser
from parsers.bank.kb_bank import KBBankParser
from parsers.bank.shinhan_bank import ShinhanBankParser
from parsers.bank.woori_bank import WooriBankParser
from parsers.card.kb_card import KBCardParser
from parsers.card.shinhan_card import ShinhanCardParser

# 업로드 시 bank_code 로 파서 선택 (Task 3-3 에서 사용)
PARSER_REGISTRY: dict[str, type[BaseStatementParser]] = {
    "KB": KBBankParser,
    "SHINHAN": ShinhanBankParser,
    "IBK": IBKBankParser,
    "HANA": HanaBankParser,
    "WOORI": WooriBankParser,
    "SHINHAN_CARD": ShinhanCardParser,
    "KB_CARD": KBCardParser,
}


def get_parser(bank_code: str) -> BaseStatementParser:
    """bank_code 에 해당하는 파서 인스턴스를 반환한다."""
    cls = PARSER_REGISTRY.get(bank_code.upper())
    if cls is None:
        raise ValueError(f"지원하지 않는 은행/카드 코드: {bank_code}")
    return cls()


__all__ = [
    "BaseStatementParser",
    "ParsedTransaction",
    "PARSER_REGISTRY",
    "get_parser",
]
