"""통장 거래 분류를 '등록된 AI 회계사'(Brain OS 파견)에게 위임하는 분류기.

api/v1/agents.py 로 등록한 BRAIN_OS 에이전트(계정: api_endpoint/토큰/원격 agent_id)에
거래를 파견(dispatch_chat)해 계정과목을 받는다. TransactionClassifier 와 동일 인터페이스
(classify_one)를 제공하므로 BankImportService 에 그대로 주입 가능.
"""

import json

from agents.brainos import dispatch_client

# 파견 메시지 템플릿 — 회계 분류 지시 + 필수 JSON 스키마
_MESSAGE_TEMPLATE = """당신은 한국 법인 회계 전문가입니다. 아래 통장 거래를 적절한 계정과목으로 분류하세요.

회사 업종: {industry_type}
사업자 유형: {biz_type}

거래 적요: {description}
금액: {amount:,.0f}원
구분: {direction}

분류 규칙:
1. 개인 이름 + 100만원 이상 출금 → 외주용역비 의심, 원천세 확인 요청
2. AWS/Azure/GCP → 소프트웨어이용료
3. 네이버/쿠팡 정산 → 상품매출
4. 카드대금 → 미지급금
5. 국민연금/건강보험 → 복리후생비(4대보험)

반드시 아래 JSON 형식으로만 응답(다른 말 없이 JSON 만):
{{"account_code": "계정과목코드", "account_name": "계정과목명", "confidence": 0.0~1.0, "review_required": true/false, "review_reason": "검토 필요 사유", "tax_note": "세금 특이사항"}}"""


def _coerce(raw: dict) -> dict:
    return {
        "account_code": str(raw.get("account_code") or ""),
        "account_name": str(raw.get("account_name") or ""),
        "confidence": float(raw.get("confidence") or 0.0),
        "review_required": bool(raw.get("review_required", False)),
        "review_reason": raw.get("review_reason") or "",
        "tax_note": raw.get("tax_note") or "",
    }


class BrainOSClassifier:
    """등록된 Brain OS AI 회계사에게 거래 분류를 파견한다.

    파견/파싱 실패는 예외로 전파하고, 상위 _safe_classify 가 '검토 필요' 폴백으로 흡수한다.
    """

    def __init__(self, base_url: str, token: str, agent_id: str, *, client=None) -> None:
        self.base_url = base_url
        self.token = token
        self.agent_id = agent_id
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
        message = _MESSAGE_TEMPLATE.format(
            industry_type=industry_type or "-",
            biz_type=biz_type or "-",
            description=description or "-",
            amount=float(amount or 0),
            direction="출금" if is_debit else "입금",
        )
        resp = await dispatch_client.dispatch_chat(
            self.base_url, self.token, self.agent_id, message, client=self.client
        )
        text = dispatch_client.extract_reply(resp).strip()
        start = text.find("{")
        end = text.rfind("}")
        if start == -1 or end == -1:
            raise ValueError("AI 회계사 응답에서 JSON을 찾지 못함")
        return _coerce(json.loads(text[start : end + 1]))
