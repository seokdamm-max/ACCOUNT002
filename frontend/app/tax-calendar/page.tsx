"use client";

import { useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import {
  useTaxSchedules,
  useUpcomingSchedules,
  useGenerateSchedules,
  useFileSchedule,
} from "@/lib/hooks/useTaxSchedules";
import ScheduleList from "@/components/tax-calendar/ScheduleList";

export default function TaxCalendarPage() {
  const { selectedDbId, companyName } = useCurrentCompany();

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());

  const { data: schedules = [], isLoading } = useTaxSchedules(
    selectedDbId ?? undefined,
    year
  );
  const { data: upcoming = [] } = useUpcomingSchedules(selectedDbId ?? undefined);

  const generate = useGenerateSchedules();
  const file = useFileSchedule();

  async function handleGenerate() {
    if (!confirm(`${year}년 세무 일정을 자동 생성하시겠습니까?`)) return;
    try {
      const result = await generate.mutateAsync(year);
      alert(`생성 완료: ${result.created}건 생성, ${result.skipped}건 이미 존재`);
    } catch {
      alert("일정 생성 중 오류가 발생했습니다.");
    }
  }

  async function handleFile(id: number) {
    if (!confirm("신고완료로 처리하시겠습니까?")) return;
    await file.mutateAsync(id);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[13px]"
          >
            {[2025, 2026, 2027].map((y) => (
              <option key={y} value={y}>{y}년</option>
            ))}
          </select>
          <span className="text-[12px] text-slate-400">대상: {companyName}</span>
        </div>
        <button
          onClick={handleGenerate}
          disabled={generate.isPending}
          className="rounded-md border border-indigo-300 bg-indigo-50 px-4 py-1.5 text-[13px] text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
        >
          {generate.isPending ? "생성 중..." : "일정 생성"}
        </button>
      </div>

      {upcoming.length > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-orange-200 bg-orange-50 px-4 py-2.5">
          <span className="text-sm">⚠️</span>
          <span className="text-[13px] text-orange-800">
            D-30 이내 신고 일정 <strong>{upcoming.length}건</strong>이 있습니다.
          </span>
        </div>
      )}

      {isLoading ? (
        <div className="py-12 text-center text-[13px] text-slate-400">불러오는 중...</div>
      ) : (
        <ScheduleList
          schedules={schedules}
          onFile={handleFile}
          filing={file.isPending}
        />
      )}
    </div>
  );
}
