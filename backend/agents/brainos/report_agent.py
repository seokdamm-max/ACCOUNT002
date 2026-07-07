"""Brain OS 재무보고 파견 에이전트."""

from agents.brainos.base_agent import BrainOSAgent


class ReportAgent(BrainOSAgent):
    """재무보고(FINANCIAL_REPORT) 업무를 Brain OS 에 파견."""

    async def dispatch_report(self, company_data: dict, report_params: dict) -> dict:
        payload = {
            "company": company_data,
            "report_params": report_params,   # year, month, report_type 등
        }
        return await self.dispatch_task("FINANCIAL_REPORT", payload)
