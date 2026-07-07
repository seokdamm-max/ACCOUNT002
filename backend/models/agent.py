"""에이전트 등록 모델 (agents)."""

from sqlalchemy import Boolean, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class Agent(IntPkMixin, TimestampMixin, Base):
    """AI 서비스 연결 등록 정보 (Claude API / Brain OS / OpenAI 등)."""

    __tablename__ = "agents"

    name: Mapped[str] = mapped_column(String(100), nullable=False)
    provider: Mapped[str | None] = mapped_column(String(50))          # 'anthropic','openai','google',...
    agent_type: Mapped[str] = mapped_column(String(20), nullable=False)  # CLAUDE_API|BRAIN_OS|CUSTOM
    auth_type: Mapped[str] = mapped_column(String(20), default="API_KEY")  # API_KEY|OAUTH|NONE
    api_endpoint: Mapped[str | None] = mapped_column(Text)
    api_key_enc: Mapped[str | None] = mapped_column(Text)  # 암호화 저장 (API 키 또는 OAuth 토큰)
    model_name: Mapped[str | None] = mapped_column(String(100))
    capabilities: Mapped[dict | None] = mapped_column(JSONB)  # 처리 가능 업무 목록
    config: Mapped[dict | None] = mapped_column(JSONB)  # 추가 설정
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
