"""Brain OS 파견 이력 모델 (dispatch_tasks).

AI등록 화면에서 등록한 Brain OS 에이전트에 채팅/업무를 파견할 때마다 1건씩 기록한다.
원격 응답(response)·세션·태스크 식별자를 보관해 운영/추적에 사용한다.
"""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base, IntPkMixin, TimestampMixin


class DispatchTask(IntPkMixin, TimestampMixin, Base):
    """Brain OS 에이전트 파견 1건."""

    __tablename__ = "dispatch_tasks"

    agent_id: Mapped[int] = mapped_column(
        ForeignKey("agents.id"), nullable=False, index=True
    )
    company_id: Mapped[int | None] = mapped_column(Integer)
    session_id: Mapped[str | None] = mapped_column(String(120))
    brainos_task_id: Mapped[str | None] = mapped_column(String(120))
    message: Mapped[str] = mapped_column(Text, nullable=False)
    request: Mapped[dict | None] = mapped_column(JSONB)
    response: Mapped[dict | None] = mapped_column(JSONB)
    # DISPATCHED | COMPLETED | ERROR | (원격 상태 동기화 값)
    status: Mapped[str] = mapped_column(String(30), default="DISPATCHED")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
