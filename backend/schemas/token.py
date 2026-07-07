"""토큰 관련 Pydantic 스키마."""

from pydantic import BaseModel


class Token(BaseModel):
    """로그인 응답 토큰."""

    access_token: str
    token_type: str = "bearer"


class TokenPayload(BaseModel):
    """JWT payload 구조."""

    sub: str | None = None
    role: str | None = None
