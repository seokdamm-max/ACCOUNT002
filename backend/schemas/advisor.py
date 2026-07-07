"""AI 진단(어드바이저) Pydantic 스키마."""

from pydantic import BaseModel


class AdvisorAlert(BaseModel):
    level: str  # CRITICAL | WARNING | INFO
    title: str
    detail: str | None = None


class AdvisorMetrics(BaseModel):
    revenue: float
    expense: float
    net_income: float
    operating_cash: float
    net_change_in_cash: float
    fund_krw_balance: float
    vat_payable: float  # 부가세 납부예상(+) / 환급(−)
    unissued_count: int
    unissued_overdue: int


class AdvisorResult(BaseModel):
    company_id: int
    company_name: str
    year: int
    month: int | None = None
    ai_status: str  # AI(클로드 서술) | RULE_BASED(규칙 기반 요약)
    summary: str
    metrics: AdvisorMetrics
    alerts: list[AdvisorAlert]
    recommendations: list[str]
