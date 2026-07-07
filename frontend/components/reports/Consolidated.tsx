"use client";

import { useState } from "react";
import { type ConsolidatedData } from "@/lib/hooks/useReports";

const fmt = (n: number) => n.toLocaleString("ko-KR") + "원";

interface Props {
  data: ConsolidatedData | null | undefined;
  loading: boolean;
}

export default function Consolidated({ data, loading }: Props) {
  const [expanded, setExpanded] = useState<number | null>(null);

  if (loading) {
    return <div className="py-12 text-center text-[13px] text-slate-400">불러오는 중...</div>;
  }
  if (!data) {
    return (
      <div className="py-12 text-center text-[13px] text-slate-400">
        데이터가 없습니다.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 합산 요약 */}
      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">합산 수익 ({data.company_count}개사)</div>
          <div className="mt-1 text-lg font-semibold text-green-600">
            {fmt(data.revenue_total)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">합산 비용</div>
          <div className="mt-1 text-lg font-semibold text-red-500">
            {fmt(data.expense_total)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">합산 순이익</div>
          <div
            className={`mt-1 text-lg font-semibold ${
              data.net_income >= 0 ? "text-indigo-600" : "text-red-600"
            }`}
          >
            {fmt(data.net_income)}
          </div>
        </div>
      </div>

      {/* 사업체별 명세 */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-[12px] font-semibold text-slate-700">
          사업체별 현황
        </div>
        <table className="min-w-full divide-y divide-slate-100 text-[12px]">
          <thead className="bg-slate-50">
            <tr>
              {["사업체", "수익", "비용", "순이익"].map((h) => (
                <th
                  key={h}
                  className="px-4 py-2 text-left text-[11px] font-medium text-slate-400"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.per_company.map((c, idx) => (
              <tr
                key={c.company_id ?? idx}
                className="cursor-pointer hover:bg-slate-50"
                onClick={() => setExpanded(expanded === c.company_id ? null : c.company_id)}
              >
                <td className="px-4 py-2.5 font-medium text-slate-800">
                  {c.company_name ?? `사업체 #${c.company_id}`}
                </td>
                <td className="px-4 py-2.5 text-green-600">
                  {c.revenue_total.toLocaleString("ko-KR")}원
                </td>
                <td className="px-4 py-2.5 text-red-500">
                  {c.expense_total.toLocaleString("ko-KR")}원
                </td>
                <td
                  className={`px-4 py-2.5 font-semibold ${
                    c.net_income >= 0 ? "text-indigo-600" : "text-red-600"
                  }`}
                >
                  {c.net_income.toLocaleString("ko-KR")}원
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
