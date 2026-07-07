"""통장 거래 분류 에이전트 (Claude, 구조화 JSON 응답) — DEV_SPEC §10-4."""

import json

from config import settings

SYSTEM_PROMPT_TEMPLATE = """당신은 한국 법인 회계 전문가입니다.
통장 거래 내역을 분석하여 적절한 계정과목으로 분류하세요.

회사 업종: {industry_type}
사업자 유형: {biz_type}

분류 규칙:
1. 개인 이름 + 100만원 이상 출금 → 외주용역비 의심, 원천세 확인 요청
2. AWS/Azure/GCP → 소프트웨어이용료
3. 네이버/쿠팡 정산 → 상품매출
4. 카드대금 → 미지급금
5. 국민연금/건강보험 → 복리후생비(4대보험)

반드시 아래 JSON 형식으로만 응답:
{{
  "account_code": "계정과목 코드",
  "account_name": "계정과목명",
  "confidence": 0.0~1.0,
  "review_required": true/false,
  "review_reason": "검토 필요 사유 (있으면)",
  "tax_note": "세금 관련 특이사항 (있으면)"
}}
"""


def _coerce(raw: dict) -> dict:
    """모델 응답을 표준 분류 dict 로 정규화(기본값 채움)."""
    return {
        "account_code": str(raw.get("account_code") or ""),
        "account_name": str(raw.get("account_name") or ""),
        "confidence": float(raw.get("confidence") or 0.0),
        "review_required": bool(raw.get("review_required", False)),
        "review_reason": raw.get("review_reason") or "",
        "tax_note": raw.get("tax_note") or "",
    }


def _fallback(reason: str) -> dict:
    return {
        "account_code": "",
        "account_name": "",
        "confidence": 0.0,
        "review_required": True,
        "review_reason": reason,
        "tax_note": "",
    }


class TransactionClassifier:
    """거래 1건을 계정과목으로 분류한다."""

    def __init__(self, *, client=None, model: str = "claude-opus-4-8") -> None:
        self.model = model
        if client is None:
            from anthropic import AsyncAnthropic

            client = AsyncAnthropic(api_key=settings.ANTHROPIC_API_KEY)
        self.client = client

    async def classify_one(
        self,
        *,
        description: str,
        amount: float,
        is_debit: bool,
        industry_type: str,
        biz_type: str,
    ) -> dict:
        """거래를 분류해 표준 dict 반환. 실패 시 review 폴백."""
        system = SYSTEM_PROMPT_TEMPLATE.format(
            industry_type=industry_type, biz_type=biz_type
        )
        user = (
            f"거래 적요: {description}\n"
            f"금액: {amount:,.0f}원\n"
            f"구분: {'출금' if is_debit else '입금'}"
        )
        resp = await self.client.messages.create(
            model=self.model,
            max_tokens=512,
            system=system,
            messages=[{"role": "user", "content": user}],
        )
        text = "".join(
            getattr(b, "text", "") for b in resp.content if getattr(b, "type", None) == "text"
        ).strip()
        try:
            # 코드펜스/잡텍스트 제거 후 JSON 추출
            start = text.find("{")
            end = text.rfind("}")
            if start == -1 or end == -1:
                return _fallback("JSON 응답 없음")
            return _coerce(json.loads(text[start : end + 1]))
        except (json.JSONDecodeError, ValueError, TypeError):
            return _fallback("JSON 파싱 실패")
