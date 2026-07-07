"use client";

import { type Company, type Schedule } from "@/lib/hooks/useDashboard";
import { COMPANIES } from "@/constants/companies";
import { bizTypeLabel } from "@/constants/bizTypes";

export default function CompanyStatusTable({
  companies,
  schedules,
}: {
  companies: Company[];
  schedules: Schedule[];
}) {
  const tagColor = (dbId: number) =>
    COMPANIES.find((c) => c.dbId === dbId)?.color ?? "bg-slate-100 text-slate-700";

  const statsFor = (companyId: number) => {
    const rows = schedules.filter((s) => s.company_id === companyId);
    const pending = rows.filter((s) => s.status === "PENDING").length;
    const filed = rows.filter((s) => s.status === "FILED").length;
    return { total: rows.length, pending, filed };
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-4 py-3 text-[13px] font-medium text-slate-700">
        5개 사업체 세무 현황 (올해)
      </div>
      <table className="w-full text-left">
        <thead>
          <tr className="border-b border-slate-100 text-[11px] uppercase text-slate-400">
            <th className="px-4 py-2">사업체</th>
            <th className="px-4 py-2">유형</th>
            <th className="px-4 py-2 text-right">일정</th>
            <th className="px-4 py-2 text-right">대기</th>
            <th className="px-4 py-2 text-right">완료</th>
          </tr>
        </thead>
        <tbody className="text-[12px] text-slate-700">
          {companies.length === 0 ? (
            <tr>
              <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                사업체 데이터가 없습니다 (로그인 필요).
              </td>
            </tr>
          ) : (
            companies.map((c) => {
              const s = statsFor(c.id);
              return (
                <tr key={c.id} className="border-b border-slate-50">
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-medium ${tagColor(c.id)}`}
                    >
                      {c.name}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">{bizTypeLabel(c.biz_type)}</td>
                  <td className="px-4 py-2.5 text-right">{s.total}</td>
                  <td className="px-4 py-2.5 text-right text-amber-600">{s.pending}</td>
                  <td className="px-4 py-2.5 text-right text-green-700">{s.filed}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
