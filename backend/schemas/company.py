"""사업체 관련 Pydantic 스키마."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

# 조직형태(법인격). 법인 계열은 모두 CORP_* 접두사 → is_corporate() 로 그룹 판정.
BizType = Literal[
    "CORP_STOCK",  # 주식회사
    "CORP_LLC",  # 유한회사
    "CORP_LLLC",  # 유한책임회사
    "CORP_LP",  # 합자회사
    "CORP_GP",  # 합명회사
    "CORP_ETC",  # 기타법인
    "INDIVIDUAL",  # 개인사업자
]
# 부가세 과세유형 (조직형태와 독립된 축).
VatType = Literal["GENERAL", "SIMPLIFIED", "EXEMPT"]  # 일반 / 간이 / 면세


class CompanyCreate(BaseModel):
    """사업체 생성 요청."""

    code: str | None = Field(default=None, max_length=10, examples=["C006"])  # 미입력 시 자동 할당
    name: str = Field(max_length=200)
    biz_type: BizType
    industry_type: str = Field(max_length=30, examples=["IT_CONSULTING", "ECOMMERCE"])
    vat_type: VatType
    biz_reg_no: str = Field(max_length=10)
    corp_reg_no: str | None = Field(default=None, max_length=13)
    fiscal_year_end: int = 12
    representative_name: str | None = Field(default=None, max_length=50)
    address: str | None = None


class CompanyUpdate(BaseModel):
    """사업체 부분 수정 요청 (전 필드 선택)."""

    name: str | None = Field(default=None, max_length=200)
    biz_type: BizType | None = None
    industry_type: str | None = Field(default=None, max_length=30)
    vat_type: VatType | None = None
    biz_reg_no: str | None = Field(default=None, max_length=10)
    corp_reg_no: str | None = Field(default=None, max_length=13)
    fiscal_year_end: int | None = None
    representative_name: str | None = Field(default=None, max_length=50)
    address: str | None = None
    is_active: bool | None = None


class CompanyRead(BaseModel):
    """사업체 응답."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    biz_type: str
    industry_type: str
    vat_type: str
    biz_reg_no: str
    corp_reg_no: str | None = None
    fiscal_year_end: int
    representative_name: str | None = None
    address: str | None = None
    is_active: bool
    created_by: int | None = None


class CompanyAccessGrant(BaseModel):
    """업체 접근 권한 부여 요청(주관리자)."""

    user_id: int


class CompanyMember(BaseModel):
    """업체 접근 권한이 있는 사용자."""

    user_id: int
    email: str
    full_name: str | None = None
