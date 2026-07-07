"""Claude 급여 에이전트 테스트 (fake client — 네트워크/키 불필요)."""

import asyncio
from types import SimpleNamespace

from agents.claude.base_agent import BaseClaudeAgent
from agents.claude.payroll_agent import (
    _h_calculate_4_insurance,
    _h_calculate_gross_pay,
    _h_calculate_income_tax,
)
from agents.claude.tools import PAYROLL_TOOLS


def _text(t):
    return SimpleNamespace(type="text", text=t)


def _tool_use(name, tool_id, tool_input):
    return SimpleNamespace(type="tool_use", name=name, id=tool_id, input=tool_input)


class FakeMessages:
    def __init__(self, responses):
        self._responses = list(responses)
        self.calls = 0

    async def create(self, **kwargs):
        resp = self._responses[self.calls]
        self.calls += 1
        return resp


class FakeClient:
    def __init__(self, responses):
        self.messages = FakeMessages(responses)


def _drive(agent, message):
    """async generator 를 동기적으로 소비해 이벤트 리스트 반환."""

    async def _collect():
        return [ev async for ev in agent.run(message)]

    return asyncio.run(_collect())


def test_agent_tool_use_loop():
    """tool_use → tool_result → end_turn 순서로 이벤트를 방출하고 핸들러를 호출."""
    responses = [
        # 1턴: 도구 호출
        SimpleNamespace(
            stop_reason="tool_use",
            content=[
                _text("총지급액을 계산하겠습니다."),
                _tool_use("calculate_gross_pay", "toolu_1", {"base_salary": 3_000_000}),
            ],
        ),
        # 2턴: 종료
        SimpleNamespace(stop_reason="end_turn", content=[_text("계산 완료.")]),
    ]
    agent = BaseClaudeAgent(
        client=FakeClient(responses),
        system="sys",
        tools=PAYROLL_TOOLS,
        tool_handlers={"calculate_gross_pay": _h_calculate_gross_pay},
    )

    events = _drive(agent, "급여 계산해줘")
    types = [e["type"] for e in events]

    assert types == ["text", "tool_use", "tool_result", "text", "done"]
    # 핸들러가 실제 엔진을 호출해 gross_pay 반환
    tr = next(e for e in events if e["type"] == "tool_result")
    assert tr["output"] == {"gross_pay": 3_000_000}
    assert events[-1]["stop_reason"] == "end_turn"


def test_agent_max_iterations_guard():
    """도구만 계속 호출해도 MAX_ITERATIONS 후 종료된다."""
    loop_resp = SimpleNamespace(
        stop_reason="tool_use",
        content=[_tool_use("calculate_gross_pay", "t", {"base_salary": 1_000_000})],
    )
    agent = BaseClaudeAgent(
        client=FakeClient([loop_resp] * 50),
        system="sys",
        tools=PAYROLL_TOOLS,
        tool_handlers={"calculate_gross_pay": _h_calculate_gross_pay},
    )
    events = _drive(agent, "무한")
    assert events[-1] == {"type": "done", "stop_reason": "max_iterations"}


# ----- 핸들러 단위 (엔진 일치, DB/키 무관) -----

def test_handler_income_tax_matches_engine():
    out = _h_calculate_income_tax({"monthly_pay": 3_000_000, "dependents": 1})
    assert out["income_tax"] >= 0
    assert out["local_income_tax"] == int(round(out["income_tax"] * 0.1 / 10) * 10)


def test_handler_insurance_matches_engine():
    out = _h_calculate_4_insurance({"monthly_pay": 3_000_000, "company_type": "IT_SERVICE"})
    assert out["employee"]["national_pension"] == 135_000
    assert out["employee"]["health_insurance"] == 106_350
