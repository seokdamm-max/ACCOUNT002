"""Brain OS API 파견 에이전트 기본 클래스 (DEV_SPEC §7-2)."""

import httpx

from config import settings


class BrainOSAgent:
    """Brain OS 에 전문 업무(세무신고/재무보고 등)를 파견한다.

    BRAIN_OS_API_URL 미설정/호출 실패 시 에러 dict 를 반환(graceful).
    client 주입 가능(테스트).
    """

    def __init__(self, *, client: httpx.AsyncClient | None = None) -> None:
        self._client = client

    def _configured(self) -> bool:
        return bool(settings.BRAIN_OS_API_URL) and "여기에" not in settings.BRAIN_OS_API_KEY

    async def dispatch_task(self, task_type: str, payload: dict) -> dict:
        """Brain OS 에 업무 파견 요청."""
        if not self._configured():
            return {"status": "skipped", "reason": "Brain OS 미설정 (URL/KEY)"}

        headers = {
            "Authorization": f"Bearer {settings.BRAIN_OS_API_KEY}",
            "X-Agent-Type": task_type,
            "Content-Type": "application/json",
        }
        body = {"task_type": task_type, "company_data": payload}
        try:
            client = self._client or httpx.AsyncClient(timeout=15)
            close = self._client is None
            try:
                resp = await client.post(
                    f"{settings.BRAIN_OS_API_URL.rstrip('/')}/v1/tasks",
                    json=body,
                    headers=headers,
                )
                resp.raise_for_status()
                return {"status": "dispatched", "result": resp.json()}
            finally:
                if close:
                    await client.aclose()
        except Exception as exc:  # noqa: BLE001 - 파견 실패 흡수
            return {"status": "error", "error": f"{exc.__class__.__name__}: {exc}"}
