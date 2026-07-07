"""에이전트 채팅 Pydantic 스키마."""

from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    """에이전트 채팅 요청."""

    company_id: int
    message: str = Field(min_length=1)
    agent_id: int | None = None
    context: dict | None = None
