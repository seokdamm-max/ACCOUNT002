"""Brain OS 파견(dispatch) API 클라이언트.

실측 계약 (Brain OS 로컬 :8011):
  - GET  {base}/api/v1/dispatch/agents      (Authorization: Bearer <token>)  → 파견 가능 에이전트 배열
  - POST {base}/api/v1/dispatch/chat         body {agent_id, message, session_id?, end_user_id?} → 자유 JSON
  - GET  {base}/api/tasks/{task_id}          (best-effort, 원격 상태 폴링)

base_url 은 오리진(예: http://localhost:8011). 끝의 슬래시/`/api` 접미는 정규화한다.
"""

import httpx


def _normalize_base(base_url: str) -> str:
    """오리진만 남긴다. 사용자가 /api 나 /api/v1 까지 붙여도 흡수."""
    b = (base_url or "").rstrip("/")
    for suffix in ("/api/v1", "/api"):
        if b.endswith(suffix):
            b = b[: -len(suffix)]
    return b.rstrip("/")


def _headers(token: str) -> dict:
    return {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }


async def list_dispatch_agents(
    base_url: str, token: str, *, client: httpx.AsyncClient | None = None
) -> list[dict]:
    """파견 가능한 에이전트 목록. 실패 시 예외 전파(상위에서 변환)."""
    base = _normalize_base(base_url)
    owns = client is None
    client = client or httpx.AsyncClient(timeout=15)
    try:
        resp = await client.get(
            f"{base}/api/v1/dispatch/agents", headers=_headers(token)
        )
        resp.raise_for_status()
        data = resp.json()
        return data if isinstance(data, list) else data.get("agents", [])
    finally:
        if owns:
            await client.aclose()


async def dispatch_chat(
    base_url: str,
    token: str,
    agent_id: str,
    message: str,
    *,
    session_id: str | None = None,
    end_user_id: str | None = None,
    client: httpx.AsyncClient | None = None,
) -> dict:
    """에이전트에 메시지를 파견. 자유 JSON 응답 반환."""
    base = _normalize_base(base_url)
    body: dict = {"agent_id": agent_id, "message": message}
    if session_id:
        body["session_id"] = session_id
    if end_user_id:
        body["end_user_id"] = end_user_id

    owns = client is None
    client = client or httpx.AsyncClient(timeout=60)
    try:
        resp = await client.post(
            f"{base}/api/v1/dispatch/chat", json=body, headers=_headers(token)
        )
        resp.raise_for_status()
        return resp.json()
    finally:
        if owns:
            await client.aclose()


async def get_task(
    base_url: str, token: str, task_id: str, *, client: httpx.AsyncClient | None = None
) -> dict | None:
    """원격 태스크 상태(best-effort). 인증/미지원 시 None."""
    base = _normalize_base(base_url)
    owns = client is None
    client = client or httpx.AsyncClient(timeout=15)
    try:
        resp = await client.get(f"{base}/api/tasks/{task_id}", headers=_headers(token))
        if resp.status_code >= 400:
            return None
        return resp.json()
    except Exception:  # noqa: BLE001 - 폴링 실패 흡수
        return None
    finally:
        if owns:
            await client.aclose()


def extract_session_id(resp: dict) -> str | None:
    """파견 응답에서 세션 식별자 추출(키 명칭이 구현마다 달라 폭넓게 탐색)."""
    for k in ("session_id", "sessionId", "session", "conversation_id", "thread_id"):
        v = resp.get(k)
        if isinstance(v, str) and v:
            return v
    return None


def extract_task_id(resp: dict) -> str | None:
    """파견 응답에서 태스크 식별자 추출."""
    for k in ("task_id", "taskId", "id", "dispatch_id"):
        v = resp.get(k)
        if isinstance(v, (str, int)) and str(v):
            return str(v)
    return None


def extract_reply(resp: dict) -> str:
    """파견 응답에서 에이전트의 답변 텍스트를 추출(구현마다 키가 달라 폭넓게 탐색)."""
    if not isinstance(resp, dict):
        return str(resp or "")
    for k in ("reply", "message", "content", "text", "output", "answer", "response", "result", "data"):
        v = resp.get(k)
        if isinstance(v, str) and v.strip():
            return v
        # Claude 스타일 블록 배열: [{type:text, text:...}]
        if isinstance(v, list):
            parts = [b.get("text", "") for b in v if isinstance(b, dict)]
            joined = "".join(p for p in parts if p)
            if joined.strip():
                return joined
        # 중첩 dict(예: {"data": {"reply": ...}})
        if isinstance(v, dict):
            nested = extract_reply(v)
            if nested.strip():
                return nested
    return ""
