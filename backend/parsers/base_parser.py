"""파서 베이스 클래스 + 공통 헬퍼.

각 은행/카드 파서는 config(FILE_KIND, BANK_CODE, COLUMN_MAP)만 선언하면
공통 `_parse_table()` 이 헤더 탐지·정규화를 처리한다.

⚠️ 헤더명은 한국 은행/카드 표준 다운로드 형식을 '추정'한 것이다.
   실제 파일 입수 시 각 파서의 COLUMN_MAP 만 보정하면 된다.
"""

import csv
import io
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import date, datetime
from html.parser import HTMLParser

from openpyxl import load_workbook

# 정규화 컬럼 키
COL_DATE = "transaction_date"
COL_DESC = "description"
COL_DEBIT = "debit"  # 출금/이용
COL_CREDIT = "credit"  # 입금
COL_BALANCE = "balance"

_DATE_FORMATS = ("%Y-%m-%d", "%Y.%m.%d", "%Y/%m/%d", "%Y%m%d")
_DATETIME_FORMATS = (
    "%Y-%m-%d %H:%M:%S",
    "%Y.%m.%d %H:%M:%S",
    "%Y-%m-%d %H:%M",
    "%Y.%m.%d %H:%M",
)


@dataclass
class ParsedTransaction:
    """정규화된 거래 1건 (BankTransaction 컬럼과 매핑)."""

    transaction_date: date
    description: str = ""
    debit: float = 0.0
    credit: float = 0.0
    balance: float | None = None
    raw_data: dict = field(default_factory=dict)


def clean_amount(value) -> float:
    """'1,234,560' / 공백 / 빈칸 / 숫자 → float."""
    if value is None:
        return 0.0
    if isinstance(value, (int, float)):
        return float(value)
    s = str(value).strip().replace(",", "").replace("₩", "").replace("원", "")
    if s in ("", "-"):
        return 0.0
    try:
        return float(s)
    except ValueError:
        return 0.0


def parse_date(value) -> date | None:
    """여러 포맷의 날짜/일시 문자열 → date. 실패 시 None."""
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    s = str(value).strip()
    # 일시(시간 포함)는 날짜 부분만
    for fmt in _DATETIME_FORMATS:
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            pass
    for fmt in _DATE_FORMATS:
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            pass
    # 'YYYY-MM-DD ...' 처럼 앞부분만 날짜인 경우
    head = s.split()[0] if s else ""
    for fmt in _DATE_FORMATS:
        try:
            return datetime.strptime(head, fmt).date()
        except ValueError:
            pass
    return None


def _decode_best(data: bytes) -> str:
    """한국 은행 파일 인코딩 자동 판별(utf-8/BOM/cp949/euc-kr)."""
    for enc in ("utf-8-sig", "utf-8", "cp949", "euc-kr"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


class _HTMLTableParser(HTMLParser):
    """HTML 표를 행 리스트로 추출(중첩 표는 각각 별도 수집)."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.tables: list[list[list[str]]] = []
        self._table: list[list[str]] | None = None
        self._row: list[str] | None = None
        self._cell: list[str] | None = None

    def handle_starttag(self, tag, attrs):  # noqa: D102
        t = tag.lower()
        if t == "table":
            self._table = []
            self.tables.append(self._table)
        elif t == "tr" and self._table is not None:
            self._row = []
            self._table.append(self._row)
        elif t in ("td", "th") and self._row is not None:
            self._cell = []
        elif t == "br" and self._cell is not None:
            self._cell.append(" ")

    def handle_data(self, data):  # noqa: D102
        if self._cell is not None:
            self._cell.append(data)

    def handle_endtag(self, tag):  # noqa: D102
        t = tag.lower()
        if t in ("td", "th") and self._cell is not None and self._row is not None:
            self._row.append("".join(self._cell).replace("\xa0", " ").strip())
            self._cell = None
        elif t == "tr":
            self._row = None
        elif t == "table":
            self._table = None


def _read_html_table(data: bytes) -> list[list]:
    """HTML(표) → 행 리스트. 셀 수가 가장 많은 표를 데이터 표로 선택."""
    parser = _HTMLTableParser()
    parser.feed(_decode_best(data))
    tables = [[r for r in t if r] for t in parser.tables if t]
    tables = [t for t in tables if t]
    if not tables:
        raise ValueError("HTML 표를 찾지 못했습니다.")
    best = max(tables, key=lambda t: sum(len(r) for r in t))
    return [list(r) for r in best]


def _looks_html(data: bytes) -> bool:
    head = data[:2048].lstrip().lower()
    sample = data[:20000].lower()
    return head.startswith(b"<") and (
        b"<table" in sample or b"<html" in head or b"<tr" in sample
    )


def _read_xls_rows(data: bytes) -> list[list]:
    """구형 .xls(BIFF/OLE2) → 행 리스트. 날짜 셀은 datetime 으로 변환."""
    import xlrd

    book = xlrd.open_workbook(file_contents=data)
    sh = book.sheet_by_index(0)
    out: list[list] = []
    for i in range(sh.nrows):
        row = []
        for j in range(sh.ncols):
            c = sh.cell(i, j)
            if c.ctype == 3:  # 날짜 셀(직렬값) → datetime
                try:
                    row.append(xlrd.xldate_as_datetime(c.value, book.datemode))
                    continue
                except Exception:  # noqa: BLE001
                    pass
            row.append(c.value)
        out.append(row)
    return out


def read_xlsx_rows(file_path) -> list[list]:
    """엑셀/HTML 첫 시트를 행 리스트로 읽는다.

    확장자가 .xls/.xlsx 여도 실제 형식(매직바이트)을 우선한다:
    - HTML 표(국민은행 외화계좌 조회 등) → 표 파싱
    - PK.. (xlsx zip) → openpyxl
    - D0CF11E0.. (구형 .xls BIFF/OLE2, 국민은행 통장 등) → xlrd
    - 그 외 → CSV 시도
    """
    with open(file_path, "rb") as f:
        data = f.read()
    if _looks_html(data):
        return _read_html_table(data)
    # 실제 xlsx(zip)
    if data[:4] == b"PK\x03\x04":
        wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        ws = wb.active
        rows = [list(r) for r in ws.iter_rows(values_only=True)]
        wb.close()
        return rows
    # 구형 .xls(OLE2/BIFF)
    if data[:8] == b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1":
        return _read_xls_rows(data)
    # 확장자/매직으로 확신 못 할 때: xlsx→xls→csv 순서로 시도
    try:
        wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        ws = wb.active
        rows = [list(r) for r in ws.iter_rows(values_only=True)]
        wb.close()
        return rows
    except Exception:  # noqa: BLE001
        pass
    try:
        return _read_xls_rows(data)
    except Exception:  # noqa: BLE001
        pass
    text = _decode_best(data)
    return [row for row in csv.reader(io.StringIO(text))]


def read_csv_rows(file_path) -> list[list]:
    """csv 를 행 리스트로 읽는다. HTML 표면 자동 전환, 인코딩 자동 판별."""
    with open(file_path, "rb") as f:
        data = f.read()
    if _looks_html(data):
        return _read_html_table(data)
    text = _decode_best(data)
    return [row for row in csv.reader(io.StringIO(text))]


class BaseStatementParser(ABC):
    """은행/카드 명세서 파서 베이스 (config-driven)."""

    FILE_KIND: str = "xlsx"  # 'xlsx' | 'csv'
    BANK_CODE: str = ""
    # 정규화 컬럼 → 가능한 헤더명 후보 리스트
    COLUMN_MAP: dict[str, list[str]] = {}
    # 카드처럼 '입금' 개념이 없으면 이용금액을 debit 으로
    AMOUNT_AS_DEBIT_KEY: str | None = None  # 예: "이용금액"

    def _read_rows(self, file_path) -> list[list]:
        if self.FILE_KIND == "csv":
            return read_csv_rows(file_path)
        return read_xlsx_rows(file_path)

    def _find_header(self, rows: list[list]) -> tuple[int, dict[str, int]]:
        """헤더 행 인덱스와 {정규화컬럼: 열인덱스} 매핑을 찾는다.

        헤더명은 은행/버전마다 미세하게 달라(예: '출금액' vs '출금액(원)' vs '찾으신 금액')
        공백·괄호 제거 후 부분일치로 매칭한다.
        """
        def norm(s: str) -> str:
            s = str(s or "").strip().lower()
            for ch in (" ", "\n", "\t", "(", ")", "[", "]", "-", "_", ",", "원", ":"):
                s = s.replace(ch, "")
            return s

        wanted = {k: [norm(v) for v in names] for k, names in self.COLUMN_MAP.items()}
        for idx, row in enumerate(rows[:30]):
            cells = [norm(c) for c in row]
            mapping: dict[str, int] = {}
            for col_key, names in wanted.items():
                for j, cell in enumerate(cells):
                    if not cell or j in mapping.values():
                        continue
                    if any(n and (n in cell or cell in n) for n in names):
                        mapping[col_key] = j
                        break
            # 날짜 + 다른 열(적요/출금/입금/잔액) 1개 이상 잡히면 헤더로 간주
            if COL_DATE in mapping and len(mapping) >= 2:
                return idx, mapping
        raise ValueError(
            f"{self.BANK_CODE}: 헤더(거래일자 + 출금/입금) 열을 찾지 못했습니다. "
            f"파일에 거래내역 표가 포함됐는지 확인하거나, 자금일보 '엑셀 가져오기'를 이용하세요."
        )

    def _parse_table(self, file_path) -> list[ParsedTransaction]:
        rows = self._read_rows(file_path)
        header_idx, cols = self._find_header(rows)

        results: list[ParsedTransaction] = []
        for row in rows[header_idx + 1 :]:
            if row is None:
                continue
            cells = list(row)

            def cell(key: str):
                j = cols.get(key)
                if j is None or j >= len(cells):
                    return None
                return cells[j]

            tx_date = parse_date(cell(COL_DATE))
            if tx_date is None:
                continue  # 빈 행/합계 행 스킵

            if self.AMOUNT_AS_DEBIT_KEY:
                debit = clean_amount(cell(COL_DEBIT))
                credit = 0.0
            else:
                debit = clean_amount(cell(COL_DEBIT))
                credit = clean_amount(cell(COL_CREDIT))

            balance_raw = cell(COL_BALANCE)
            balance = clean_amount(balance_raw) if balance_raw not in (None, "") else None

            raw = {
                str(k): (str(v) if v is not None else None)
                for k, v in zip(self.COLUMN_MAP.keys(), [cell(k) for k in self.COLUMN_MAP])
            }

            results.append(
                ParsedTransaction(
                    transaction_date=tx_date,
                    description=str(cell(COL_DESC) or "").strip(),
                    debit=debit,
                    credit=credit,
                    balance=balance,
                    raw_data=raw,
                )
            )
        return results

    @abstractmethod
    def parse(self, file_path) -> list[ParsedTransaction]:
        """파일을 정규화 거래 리스트로 파싱."""
        ...
