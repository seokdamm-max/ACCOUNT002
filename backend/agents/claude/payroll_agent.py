"""Claude 급여 에이전트 — 계산 엔진을 Tool 로 노출하고 결과를 DB에 저장."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from agents.claude.base_agent import BaseClaudeAgent
from agents.claude.tools import PAYROLL_TOOLS
from config import settings
from core.payroll.calculator import calculate_gross_pay, calculate_payroll
from core.payroll.income_tax import calculate_income_tax
from core.payroll.insurance import calculate_insurance
from models import Employee, PayrollRecord

SYSTEM_PROMPT = """당신은 한국 법인 회계의 급여 전문가입니다.
사용자의 요청을 처리하기 위해 제공된 도구를 사용해 급여를 계산하고 저장하세요.

원칙:
1. 총지급액 → 근로소득세 → 4대보험 순으로 계산합니다.
2. 계산이 끝나면 save_payroll_record 로 DB에 저장합니다.
3. 금액은 원 단위 정수로 다루고, 결과를 간결한 한국어로 요약해 보고하세요.
"""

_EMP_PAY_FIELDS = ("base_salary", "meal_allowance", "transport_allowance", "other_allowance")


def _h_calculate_gross_pay(tool_input: dict) -> dict:
    gross = calculate_gross_pay(
        base_salary=tool_input["base_salary"],
        meal_allowance=tool_input.get("meal_allowance", 0),
        transport_allowance=tool_input.get("transport_allowance", 0),
        other_allowance=tool_input.get("other_allowance", 0),
        overtime_pay=tool_input.get("overtime_pay", 0),
        bonus=tool_input.get("bonus", 0),
    )
    return {"gross_pay": gross}


def _h_calculate_income_tax(tool_input: dict) -> dict:
    tax = calculate_income_tax(
        tool_input["monthly_pay"], tool_input.get("dependents", 1)
    )
    return {"income_tax": tax, "local_income_tax": int(round(tax * 0.1 / 10) * 10)}


def _h_calculate_4_insurance(tool_input: dict) -> dict:
    return calculate_insurance(
        tool_input["monthly_pay"], tool_input.get("company_type", "IT_SERVICE")
    )


def _make_save_handler(db: AsyncSession):
    """save_payroll_record 핸들러를 DB 세션에 바인딩."""

    async def _save(tool_input: dict) -> dict:
        company_id = tool_input["company_id"]
        employee_id = tool_input["employee_id"]
        year = tool_input["pay_year"]
        month = tool_input["pay_month"]
        agent_data = tool_input.get("payroll_data") or {}

        emp = await db.get(Employee, employee_id)
        if emp is None or emp.company_id != company_id:
            return {"error": "직원을 찾을 수 없거나 사업체가 일치하지 않습니다."}

        # 무결성 보장: 엔진으로 정식 계산 후 에이전트 값(숫자)으로 덮어쓰기
        base = calculate_payroll(
            {
                "base_salary": float(emp.base_salary),
                "meal_allowance": float(emp.meal_allowance or 0),
                "transport_allowance": float(emp.transport_allowance or 0),
                "other_allowance": float(emp.other_allowance or 0),
                "dependents": emp.dependents or 1,
            },
            "IT_SERVICE",
        )
        for k, v in agent_data.items():
            if k in base and isinstance(v, (int, float)):
                base[k] = v

        values = {f: getattr(emp, f) for f in _EMP_PAY_FIELDS} | base

        existing = await db.execute(
            select(PayrollRecord).where(
                PayrollRecord.company_id == company_id,
                PayrollRecord.employee_id == employee_id,
                PayrollRecord.pay_year == year,
                PayrollRecord.pay_month == month,
            )
        )
        rec = existing.scalar_one_or_none()
        if rec is None:
            rec = PayrollRecord(
                company_id=company_id,
                employee_id=employee_id,
                pay_year=year,
                pay_month=month,
                status="DRAFT",
                **values,
            )
            db.add(rec)
        elif rec.status == "DRAFT":
            for k, v in values.items():
                setattr(rec, k, v)
        else:
            return {"skipped": True, "reason": f"status={rec.status} 보존"}

        await db.commit()
        await db.refresh(rec)
        return {"id": rec.id, "status": rec.status, "net_pay": float(rec.net_pay)}

    return _save


def build_payroll_agent(db: AsyncSession, *, client=None) -> BaseClaudeAgent:
    """급여 에이전트 생성. client 미지정 시 AsyncAnthropic 사용."""
    if client is None:
        from anthropic import AsyncAnthropic

        client = AsyncAnthropic(api_key=settings.ANTHROPIC_API_KEY)

    handlers = {
        "calculate_gross_pay": _h_calculate_gross_pay,
        "calculate_income_tax": _h_calculate_income_tax,
        "calculate_4_insurance": _h_calculate_4_insurance,
        "save_payroll_record": _make_save_handler(db),
    }
    return BaseClaudeAgent(
        client=client,
        system=SYSTEM_PROMPT,
        tools=PAYROLL_TOOLS,
        tool_handlers=handlers,
    )
