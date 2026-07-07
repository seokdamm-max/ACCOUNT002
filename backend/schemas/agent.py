"""에이전트 등록/관리/활동 Pydantic 스키마."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

AgentType = Literal["CLAUDE_API", "BRAIN_OS", "CUSTOM"]
AuthType = Literal["API_KEY", "OAUTH", "NONE"]


class AgentCreate(BaseModel):
    name: str = Field(max_length=100)
    provider: str | None = None           # 'anthropic', 'openai', 'google', 'azure', 'brainos', ...
    agent_type: AgentType
    auth_type: AuthType = "API_KEY"
    api_endpoint: str | None = None
    api_key: str | None = None            # 평문 — 저장 시 암호화 (API 키 또는 OAuth 토큰)
    model_name: str | None = Field(default=None, max_length=100)
    capabilities: dict | None = None      # {"tasks": ["PAYROLL", "TAX", ...]}
    config: dict | None = None
    is_active: bool = True


class AgentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    provider: str | None = None
    agent_type: str
    auth_type: str = "API_KEY"
    api_endpoint: str | None = None
    # api_key_enc 는 의도적으로 제외
    model_name: str | None = None
    capabilities: dict | None = None
    config: dict | None = None
    is_active: bool
    created_at: datetime


class AgentActivityItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    action: str
    table_name: str
    new_value: dict | None = None
    created_at: datetime


class DispatchRequest(BaseModel):
    agent_id: int
    company_id: int
    task_type: str          # "FINANCIAL_REPORT" | "TAX_FILING"
    payload: dict | None = None


# ---------- Brain OS 파견 연동 ----------

class BrainosListRequest(BaseModel):
    """Brain OS 파견 가능 에이전트 목록 미리보기."""

    base_url: str = Field(examples=["http://localhost:8011"])
    token: str = Field(min_length=1)


class BrainosImportItem(BaseModel):
    """등록할 원격 에이전트 1건 (Brain OS 응답에서 추린 값)."""

    agent_id: str                       # 원격 에이전트 식별자
    name: str
    role: str | None = None
    meta: dict | None = None            # 원격 원본 메타


class BrainosImportRequest(BaseModel):
    base_url: str
    token: str
    agents: list[BrainosImportItem] = Field(min_length=1)


class DispatchChatRequest(BaseModel):
    message: str = Field(min_length=1)
    session_id: str | None = None
    company_id: int | None = None


class DispatchTaskRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    agent_id: int
    company_id: int | None = None
    session_id: str | None = None
    brainos_task_id: str | None = None
    message: str
    response: dict | None = None
    status: str
    created_at: datetime
    updated_at: datetime
