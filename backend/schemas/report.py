"""재무제표 Pydantic 스키마."""

from typing import Literal

from pydantic import BaseModel


class ReportLine(BaseModel):
    account_code: str
    account_name: str
    amount: float


class IncomeStatement(BaseModel):
    company_id: int
    year: int
    month: int | None = None
    revenue_total: float
    expense_total: float
    net_income: float
    revenue_lines: list[ReportLine]
    expense_lines: list[ReportLine]


class BalanceSheet(BaseModel):
    company_id: int
    as_of: str
    assets_total: float
    liabilities_total: float
    equity_total: float
    net_income: float
    balanced: bool
    asset_lines: list[ReportLine]
    liability_lines: list[ReportLine]
    equity_lines: list[ReportLine]


class CashFlowActivity(BaseModel):
    inflow: float
    outflow: float
    net: float
    lines: list[ReportLine]


class CashFlowStatement(BaseModel):
    company_id: int
    year: int
    month: int | None = None
    operating: CashFlowActivity  # 영업활동
    investing: CashFlowActivity  # 투자활동
    financing: CashFlowActivity  # 재무활동
    net_change_in_cash: float  # 현금 순증감
    beginning_cash: float  # 기초 현금
    ending_cash: float  # 기말 현금


class Consolidated(BaseModel):
    year: int
    month: int | None = None
    company_count: int
    revenue_total: float
    expense_total: float
    net_income: float
    per_company: list[dict]


class PdfRequest(BaseModel):
    report_type: Literal[
        "income-statement", "balance-sheet", "cash-flow", "consolidated"
    ]
    company_id: int | None = None
    year: int
    month: int | None = None
