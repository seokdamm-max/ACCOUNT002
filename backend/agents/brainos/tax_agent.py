"""Brain OS 세무신고 파견 에이전트."""

from agents.brainos.base_agent import BrainOSAgent


class TaxAgent(BrainOSAgent):
    """세무신고(TAX_FILING) 업무를 Brain OS 에 파견."""

    async def dispatch_filing(self, schedule: dict, company_data: dict) -> dict:
        payload = {"schedule": schedule, "company": company_data}
        return await self.dispatch_task("TAX_FILING", payload)
