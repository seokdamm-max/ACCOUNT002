"""Claude 급여 에이전트 Tool 정의 (DEV_SPEC §7-1, Anthropic tool 포맷)."""

PAYROLL_TOOLS = [
    {
        "name": "calculate_gross_pay",
        "description": "직원의 월 총지급액 계산 (기본급 + 수당 + 초과근무).",
        "input_schema": {
            "type": "object",
            "properties": {
                "base_salary": {"type": "number", "description": "기본급"},
                "meal_allowance": {"type": "number", "description": "식대"},
                "transport_allowance": {"type": "number", "description": "교통비"},
                "other_allowance": {"type": "number", "description": "기타수당"},
                "overtime_pay": {"type": "number", "description": "초과근무수당"},
                "bonus": {"type": "number", "description": "상여"},
            },
            "required": ["base_salary"],
        },
    },
    {
        "name": "calculate_income_tax",
        "description": "근로소득 간이세액표 기반 원천징수세액 계산 (근사).",
        "input_schema": {
            "type": "object",
            "properties": {
                "monthly_pay": {"type": "number", "description": "월 총지급액"},
                "dependents": {"type": "integer", "description": "부양가족 수(본인 포함)"},
            },
            "required": ["monthly_pay"],
        },
    },
    {
        "name": "calculate_4_insurance",
        "description": "4대보험료 계산 (직원 부담 + 사업주 부담).",
        "input_schema": {
            "type": "object",
            "properties": {
                "monthly_pay": {"type": "number", "description": "월 총지급액"},
                "company_type": {
                    "type": "string",
                    "description": "업종 코드(IT_CONSULTING/ECOMMERCE 등, 산재요율 결정)",
                },
            },
            "required": ["monthly_pay"],
        },
    },
    {
        "name": "save_payroll_record",
        "description": "계산된 급여 내역을 DB(payroll_records)에 DRAFT 로 저장(upsert).",
        "input_schema": {
            "type": "object",
            "properties": {
                "company_id": {"type": "integer"},
                "employee_id": {"type": "integer"},
                "pay_year": {"type": "integer"},
                "pay_month": {"type": "integer"},
                "payroll_data": {
                    "type": "object",
                    "description": "calculate_* 결과를 합친 급여 명세(gross_pay, income_tax, *_ee/_er, total_deduction, net_pay 등)",
                },
            },
            "required": ["company_id", "employee_id", "pay_year", "pay_month", "payroll_data"],
        },
    },
]


# 통장 분류 에이전트 Tool 정의 (DEV_SPEC §7-1) — 문서/참조용
BANK_CLASSIFIER_TOOLS = [
    {
        "name": "classify_transaction",
        "description": "통장 거래 내역을 계정과목으로 분류.",
        "input_schema": {
            "type": "object",
            "properties": {
                "description": {"type": "string", "description": "거래 적요"},
                "amount": {"type": "number"},
                "is_debit": {"type": "boolean"},
                "company_industry": {"type": "string"},
            },
            "required": ["description", "amount", "is_debit"],
        },
    },
    {
        "name": "flag_review_required",
        "description": "검토 필요 거래 플래그(프리랜서 의심, 고액 거래 등).",
        "input_schema": {
            "type": "object",
            "properties": {
                "transaction_id": {"type": "integer"},
                "reason": {"type": "string"},
                "alert_type": {
                    "type": "string",
                    "enum": ["FREELANCER_TAX", "DUPLICATE", "LARGE_AMOUNT", "UNKNOWN"],
                },
            },
            "required": ["transaction_id", "reason", "alert_type"],
        },
    },
]
