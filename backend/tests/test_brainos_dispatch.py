"""Brain OS dispatch 클라이언트 단위 테스트 (fake httpx)."""

import asyncio

from agents.brainos import dispatch_client


class _FakeResp:
    def __init__(self, data, status_code=200):
        self._data = data
        self.status_code = status_code
        self.text = str(data)

    def raise_for_status(self):
        if self.status_code >= 400:
            raise AssertionError("should not be called for 2xx")

    def json(self):
        return self._data


class _FakeClient:
    """get/post 호출 인자를 기록하는 fake AsyncClient."""

    def __init__(self, data):
        self._data = data
        self.calls = []

    async def get(self, url, headers=None):
        self.calls.append({"method": "GET", "url": url, "headers": headers})
        return _FakeResp(self._data)

    async def post(self, url, json=None, headers=None):
        self.calls.append({"method": "POST", "url": url, "json": json, "headers": headers})
        return _FakeResp(self._data)


def test_normalize_base():
    assert dispatch_client._normalize_base("http://localhost:8011/") == "http://localhost:8011"
    assert dispatch_client._normalize_base("http://localhost:8011/api") == "http://localhost:8011"
    assert dispatch_client._normalize_base("http://localhost:8011/api/v1") == "http://localhost:8011"


def test_list_dispatch_agents_request():
    fake = _FakeClient([{"agent_id": "a1", "name": "세무봇"}])
    out = asyncio.run(
        dispatch_client.list_dispatch_agents("http://localhost:8011", "TKN", client=fake)
    )
    assert out == [{"agent_id": "a1", "name": "세무봇"}]
    call = fake.calls[0]
    assert call["url"] == "http://localhost:8011/api/v1/dispatch/agents"
    assert call["headers"]["Authorization"] == "Bearer TKN"


def test_dispatch_chat_request_body():
    fake = _FakeClient({"reply": "ok", "session_id": "S-9", "task_id": "T-1"})
    out = asyncio.run(
        dispatch_client.dispatch_chat(
            "http://localhost:8011/", "TKN", "a1", "안녕", session_id="S-9", client=fake
        )
    )
    assert out["reply"] == "ok"
    call = fake.calls[0]
    assert call["url"] == "http://localhost:8011/api/v1/dispatch/chat"
    assert call["json"] == {"agent_id": "a1", "message": "안녕", "session_id": "S-9"}
    assert call["headers"]["Authorization"] == "Bearer TKN"


def test_extract_helpers():
    resp = {"session_id": "S-9", "task_id": "T-1"}
    assert dispatch_client.extract_session_id(resp) == "S-9"
    assert dispatch_client.extract_task_id(resp) == "T-1"
    assert dispatch_client.extract_session_id({}) is None
    assert dispatch_client.extract_task_id({"id": 5}) == "5"
