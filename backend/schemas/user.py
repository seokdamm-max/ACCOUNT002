"""사용자 관련 Pydantic 스키마."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

Role = Literal["ADMIN", "MANAGER"]
ApprovalStatus = Literal["PENDING", "APPROVED", "REJECTED"]


class UserRead(BaseModel):
    """사용자 응답 스키마(비밀번호 제외)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    full_name: str | None = None
    role: Role
    approval_status: ApprovalStatus = "APPROVED"
    must_change_password: bool = False
    is_active: bool


class UserCreate(BaseModel):
    """사용자 생성 요청(ADMIN 전용)."""

    email: EmailStr
    password: str = Field(min_length=8)
    full_name: str | None = None
    role: Role = "MANAGER"


class SignupRequest(BaseModel):
    """셀프 회원가입 요청(공개). 가입 후 관리자 승인 필요."""

    email: EmailStr
    password: str = Field(min_length=8)
    full_name: str | None = None


class UserCompaniesSet(BaseModel):
    """사용자의 접근 가능 업체 일괄 설정(주관리자)."""

    company_ids: list[int]


class ChangePasswordRequest(BaseModel):
    """비밀번호(및 선택적으로 아이디=이메일) 변경 요청."""

    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=8)
    new_email: EmailStr | None = None  # 아이디 변경 시
