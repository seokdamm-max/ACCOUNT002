"""API v1 라우터 집합.

각 도메인 라우터(companies, employees, payroll, ...)를 여기에 등록한다.
현재는 health 라우터만 연결되어 있으며, 후속 Task 에서 추가한다.
"""

from fastapi import APIRouter

from api.v1 import (
    advisor,
    agents,
    auth,
    bank_formats,
    bank_import,
    biz_partners,
    budget,
    card_usage,
    close_docs,
    companies,
    employees,
    fixed_assets,
    fund,
    health,
    journal,
    payroll,
    period_close,
    popbill,
    reconciliation,
    reports,
    sales_receipts,
    service_payments,
    tax_filing,
    tax_invoices,
    token_wallet,
)

api_router = APIRouter()
api_router.include_router(health.router, tags=["health"])
api_router.include_router(advisor.router, prefix="/advisor", tags=["advisor"])
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(companies.router, prefix="/companies", tags=["companies"])
api_router.include_router(employees.router, prefix="/employees", tags=["employees"])
api_router.include_router(payroll.router, prefix="/payroll", tags=["payroll"])
api_router.include_router(
    service_payments.router, prefix="/service-payments", tags=["service-payments"]
)
api_router.include_router(agents.router, prefix="/agents", tags=["agents"])
api_router.include_router(
    bank_import.router, prefix="/bank-import", tags=["bank-import"]
)
api_router.include_router(
    bank_formats.router, prefix="/bank-formats", tags=["bank-formats"]
)
api_router.include_router(
    biz_partners.router, prefix="/biz-partners", tags=["biz-partners"]
)
api_router.include_router(popbill.router, prefix="/popbill", tags=["popbill"])
api_router.include_router(
    tax_invoices.router, prefix="/tax-invoices", tags=["tax-invoices"]
)
api_router.include_router(
    tax_filing.router, prefix="/tax-schedules", tags=["tax-schedules"]
)
api_router.include_router(reports.router, prefix="/reports", tags=["reports"])
api_router.include_router(
    sales_receipts.router, prefix="/sales-receipts", tags=["sales-receipts"]
)
api_router.include_router(fund.router, prefix="/fund", tags=["fund"])
api_router.include_router(budget.router, tags=["budget"])
api_router.include_router(card_usage.router, tags=["card-usage"])
api_router.include_router(
    fixed_assets.router, prefix="/fixed-assets", tags=["fixed-assets"]
)
api_router.include_router(journal.router, prefix="/journal", tags=["journal"])
api_router.include_router(
    period_close.router, prefix="/period-close", tags=["period-close"]
)
api_router.include_router(close_docs.router, prefix="/close-docs", tags=["close-docs"])
api_router.include_router(
    reconciliation.router, prefix="/reconciliation", tags=["reconciliation"]
)
api_router.include_router(token_wallet.router, tags=["token-wallet"])
