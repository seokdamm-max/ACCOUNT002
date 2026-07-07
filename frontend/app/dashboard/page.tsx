"use client";

import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import { useIncomeStatement } from "@/lib/hooks/useReports";
import { useAlerts, useSchedules } from "@/lib/hooks/useDashboard";
import { useEmployees } from "@/lib/hooks/useEmployees";
import { formatKRW } from "@/lib/format";
import MetricCard from "@/components/dashboard/MetricCard";
import DeadlineAlert from "@/components/dashboard/DeadlineAlert";
import AgentActivityFeed from "@/components/dashboard/AgentActivityFeed";

export default function DashboardPage() {
  const year = new Date().getFullYear();
  const { selectedDbId, companyName } = useCurrentCompany();
  const companyId = selectedDbId ?? 0;

  const { data: income } = useIncomeStatement(companyId, year);
  const { data: alerts = [] } = useAlerts(selectedDbId);
  const { data: schedules = [] } = useSchedules(year, selectedDbId);
  const { data: employees = [] } = useEmployees(selectedDbId ?? undefined, true);

  if (selectedDbId == null) {
    return (
      <div className="py-16 text-center text-[13px] text-slate-400">
        상단에서 업체를 선택하세요.
      </div>
    );
  }

  const pending = schedules.filter((s) => s.status === "PENDING").length;
  const filed = schedules.filter((s) => s.status === "FILED").length;

  return (
    <div className="space-y-6">
      <h2 className="text-[15px] font-semibold text-slate-800">{companyName} · 현황</h2>

      {/* 메트릭 (선택 업체) */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard
          label={`총 매출 (${year}년)`}
          value={formatKRW(income?.revenue_total ?? 0)}
          sub="누계"
          accent="indigo"
        />
        <MetricCard label="당기순이익" value={formatKRW(income?.net_income ?? 0)} accent="green" />
        <MetricCard
          label="임박 마감"
          value={`${alerts.length}건`}
          sub="D-7 이내"
          accent={alerts.length > 0 ? "red" : "indigo"}
        />
        <MetricCard label="활성 직원" value={`${employees.length}명`} sub="재직 중" />
      </div>

      {/* 경고 + 활동 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <DeadlineAlert alerts={alerts} />
        <AgentActivityFeed />
      </div>

      {/* 세무 일정 요약 (선택 업체) */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="mb-3 text-[13px] font-medium text-slate-700">세무 일정 현황 ({year})</div>
        <div className="flex flex-wrap gap-6 text-[13px]">
          <div className="text-slate-600">전체 <b className="text-slate-800">{schedules.length}</b>건</div>
          <div className="text-amber-600">대기 <b>{pending}</b>건</div>
          <div className="text-green-700">신고완료 <b>{filed}</b>건</div>
        </div>
      </div>
    </div>
  );
}
