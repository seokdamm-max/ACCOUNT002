"""4대보험 통지서(공단 EDI 엑셀) 파서.

각 공단 EDI는 상단 안내행 + 헤더행(성명·주민번호·보험료 열)을 가진 표 형태다.
헤더명을 키워드로 자동 인식해 직원별 보험료를 추출한다(형식 변형에 대비해 부분일치).
정규화 결과 행: {name, rrn, ee, er, ltc_ee, ltc_er} — 보험종류별로 필요한 값만 채운다.

실제 공단 파일 열 이름은 미세하게 다를 수 있어, 샘플 확보 시 _COLS 키워드만 보정하면 된다.
"""

from api.v1.fund import _read_rows, _to_decimal  # 견고한 xlsx/xls/html/csv 리더 재사용

# 보험종류별 금액 열 키워드 (정규화 후 부분일치)
_NAME_KEYS = ["성명", "성 명", "이름", "가입자명", "근로자명", "직원명"]
_RRN_KEYS = ["주민등록번호", "주민번호", "생년월일", "주민(외국인)등록번호"]

# 각 보험별 금액 열 후보. ee=근로자부담, er=사업주부담, total=합계(반반 분할)
_COLS = {
    "NP": {  # 국민연금 9% (근로자 4.5 / 사업장 4.5)
        "ee": ["근로자부담금", "가입자부담금", "근로자부담", "본인부담금"],
        "er": ["사업장부담금", "사용자부담금", "사업주부담금", "사업장부담"],
        "total": ["연금보험료", "국민연금", "월보험료", "보험료", "고지금액", "금액"],
    },
    "HI": {  # 건강보험 + 장기요양
        "ee": ["근로자부담금", "가입자부담금", "본인부담금", "근로자부담"],
        "er": ["사업장부담금", "사용자부담금", "사업주부담금"],
        "total": ["건강보험료", "건강보험", "보수월액보험료", "보험료"],
        "ltc_total": ["장기요양보험료", "장기요양", "요양보험료"],
    },
    "EI": {  # 고용보험
        "ee": ["근로자부담금", "실업급여(근로자)", "근로자부담", "본인부담금"],
        "er": ["사업주부담금", "사업장부담금", "사용자부담금"],
        "total": ["고용보험료", "고용보험", "보험료"],
    },
    "AI": {  # 산재보험 (전액 사업주)
        "er": ["산재보험료", "산재보험", "보험료", "고지금액", "금액"],
        "total": ["산재보험료", "산재보험", "보험료"],
    },
}


def _norm(s) -> str:
    s = str(s if s is not None else "").strip().lower()
    for ch in (" ", "\n", "\t", "(", ")", "[", "]", "-", "_", ",", "원", ":", "."):
        s = s.replace(ch, "")
    return s


def _find_col(header_cells: list[str], keys: list[str]) -> int | None:
    """헤더 셀들에서 keys 중 하나와 부분일치하는 첫 열 인덱스."""
    normed = [_norm(c) for c in header_cells]
    for k in keys:
        nk = _norm(k)
        for j, cell in enumerate(normed):
            if nk and nk in cell:
                return j
    return None


def _find_header(rows: list[list], itype: str) -> tuple[int, dict[str, int]]:
    """상위 30행에서 성명 + 금액열을 가진 헤더 행을 찾는다."""
    cols_spec = _COLS[itype]
    for i, row in enumerate(rows[:30]):
        cells = [str(c) if c is not None else "" for c in row]
        name_idx = _find_col(cells, _NAME_KEYS)
        if name_idx is None:
            continue
        mapping: dict[str, int] = {"name": name_idx}
        rrn_idx = _find_col(cells, _RRN_KEYS)
        if rrn_idx is not None:
            mapping["rrn"] = rrn_idx
        for field, keys in cols_spec.items():
            idx = _find_col(cells, keys)
            if idx is not None:
                mapping[field] = idx
        # 성명 + 금액열(ee/er/total 중 하나) 이상이면 헤더로 확정
        if any(k in mapping for k in ("ee", "er", "total", "ltc_total")):
            return i, mapping
    return -1, {}


def _cell(row: list, idx: int | None):
    if idx is None or idx >= len(row):
        return None
    return row[idx]


def _split_half(total: float) -> tuple[float, float]:
    """합계만 있을 때 근로자/사업주 반반(근로자는 내림)."""
    ee = round(total / 2)
    return float(ee), float(total - ee)


def parse_notice(itype: str, filename: str, data: bytes) -> dict:
    """EDI 파일 → {rows, total_count, header_found, note}.

    rows: [{name, rrn, ee, er, ltc_ee, ltc_er}] (보험종류별 필요한 값만)
    """
    if itype not in _COLS:
        return {"rows": [], "total_count": 0, "header_found": False, "note": "알 수 없는 보험종류"}
    try:
        raw_rows = _read_rows(filename or "", data)
    except Exception as exc:  # noqa: BLE001
        return {"rows": [], "total_count": 0, "header_found": False, "note": f"파일을 읽을 수 없습니다: {exc}"}
    raw_rows = [r for r in raw_rows if any(c not in (None, "") for c in r)]
    hidx, cols = _find_header(raw_rows, itype)
    if hidx < 0:
        return {
            "rows": [], "total_count": 0, "header_found": False,
            "note": "성명·보험료 열을 찾지 못했습니다. 통지서(EDI) 원본인지 확인하세요.",
        }

    rows: list[dict] = []
    for row in raw_rows[hidx + 1:]:
        name = _cell(row, cols.get("name"))
        name = str(name).strip() if name is not None else ""
        if not name or name in ("합계", "소계", "총계"):
            continue
        rrn = _cell(row, cols.get("rrn"))
        rrn = str(rrn).strip() if rrn is not None else ""

        ee = float(_to_decimal(_cell(row, cols.get("ee")))) if "ee" in cols else 0.0
        er = float(_to_decimal(_cell(row, cols.get("er")))) if "er" in cols else 0.0
        # ee/er 없고 total만 있으면 분할
        if ee == 0 and er == 0 and "total" in cols:
            total = float(_to_decimal(_cell(row, cols.get("total"))))
            if itype == "AI":  # 산재는 전액 사업주
                er = total
            elif total:
                ee, er = _split_half(total)

        ltc_ee = ltc_er = 0.0
        if itype == "HI" and "ltc_total" in cols:
            ltc_total = float(_to_decimal(_cell(row, cols.get("ltc_total"))))
            if ltc_total:
                ltc_ee, ltc_er = _split_half(ltc_total)

        if ee == 0 and er == 0 and ltc_ee == 0 and ltc_er == 0:
            continue
        rows.append({
            "name": name[:50], "rrn": rrn[:14],
            "ee": ee, "er": er, "ltc_ee": ltc_ee, "ltc_er": ltc_er,
        })

    return {"rows": rows, "total_count": len(rows), "header_found": True, "note": ""}
