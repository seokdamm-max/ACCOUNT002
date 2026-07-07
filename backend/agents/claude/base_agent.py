"""Claude API 에이전트 기본 클래스 (manual agentic loop + Tool Use).

claude-api 스킬 기준:
- 모델 claude-opus-4-8, temperature/top_p/top_k 미전달(Opus 4.8에서 400).
- stop_reason == "tool_use" 동안 도구 디스패치 → tool_result 회신, "end_turn" 에서 종료.
client 는 생성자 주입(테스트에서 fake 주입 가능).
"""

import inspect
import json
from collections.abc import AsyncGenerator, Callable

DEFAULT_MODEL = "claude-opus-4-8"
MAX_ITERATIONS = 8  # 무한 루프 방지


class BaseClaudeAgent:
    """Tool Use 루프를 수행하는 Claude 에이전트."""

    def __init__(
        self,
        *,
        client,
        system: str,
        tools: list[dict],
        tool_handlers: dict[str, Callable],
        model: str = DEFAULT_MODEL,
        max_tokens: int = 4096,
    ) -> None:
        self.client = client
        self.system = system
        self.tools = tools
        self.tool_handlers = tool_handlers
        self.model = model
        self.max_tokens = max_tokens

    async def _dispatch(self, name: str, tool_input: dict):
        handler = self.tool_handlers.get(name)
        if handler is None:
            return {"error": f"unknown tool: {name}"}
        result = handler(tool_input)
        if inspect.isawaitable(result):
            result = await result
        return result

    async def run(
        self, user_message: str, context: dict | None = None
    ) -> AsyncGenerator[dict, None]:
        """사용자 메시지를 처리하며 이벤트(dict)를 스트리밍한다."""
        messages: list[dict] = [{"role": "user", "content": user_message}]

        for _ in range(MAX_ITERATIONS):
            resp = await self.client.messages.create(
                model=self.model,
                max_tokens=self.max_tokens,
                system=self.system,
                tools=self.tools,
                messages=messages,
            )

            # 텍스트 블록 방출
            for block in resp.content:
                if getattr(block, "type", None) == "text":
                    yield {"type": "text", "text": block.text}

            if resp.stop_reason != "tool_use":
                yield {"type": "done", "stop_reason": resp.stop_reason}
                return

            # 도구 호출 처리
            tool_uses = [b for b in resp.content if getattr(b, "type", None) == "tool_use"]
            messages.append({"role": "assistant", "content": resp.content})

            tool_results = []
            for tu in tool_uses:
                yield {"type": "tool_use", "name": tu.name, "input": tu.input}
                output = await self._dispatch(tu.name, tu.input)
                yield {"type": "tool_result", "name": tu.name, "output": output}
                tool_results.append(
                    {
                        "type": "tool_result",
                        "tool_use_id": tu.id,
                        "content": json.dumps(output, ensure_ascii=False, default=str),
                    }
                )

            messages.append({"role": "user", "content": tool_results})

        yield {"type": "done", "stop_reason": "max_iterations"}
