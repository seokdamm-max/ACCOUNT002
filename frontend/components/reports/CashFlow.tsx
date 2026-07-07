"use client";

import { type CashFlowData, type CashFlowActivity } from "@/lib/hooks/useReports";

const fmt = (n: number) => n.toLocaleString("ko-KR") + "원";
const signed = (n: number) => (n > 0 ? "+" : "") + n.toLocaleString("ko-KR") + "원";

interface Props {
  data: CashFlowData | null | undefined;
  loading: boolean;
}

export default function CashFlow({ data, loading }: Props) {
  if (loading) {
    return <div className="py-12 text-center text-[13px] text-slate-400">불러오는 중...</div>;
  }
  if (!data) {
    return (
      <div className="py-12 text-center text-[13px] text-slate-400">
        데이터가 없습니다. 기간을 선택해주세요.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 요약 카드 */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <SummaryCard label="영업활동" value={data.operating.net} />
        <SummaryCard label="투자활동" value={data.investing.net} />
        <SummaryCard label="재무활동" value={data.financing.net} />
        <SummaryCard label="현금 순증감" value={data.net_change_in_cash} strong />
      </div>

      {/* 기초/기말 현금 */}
      <div className="flex flex-wrap items-center gap-6 rounded-lg border border-slate-200 bg-white px-4 py-3 text-[13px]">
        <span className="text-slate-500">
          기초 현금 <b className="ml-1 text-slate-700">{fmt(data.beginning_cash)}</b>
        </span>
        <span className="text-slate-400">+ 순증감 {signed(data.net_change_in_cash)} =</span>
        <span className="text-slate-500">
          기말 현금 <b className="ml-1 text-indigo-700">{fmt(data.ending_cash)}</b>
        </span>
      </div>

      {/* 활동별 명세 */}
      <ActivitySection title="영업활동 현금흐름" act={data.operating} />
      <ActivitySection title="투자활동 현금흐름" act={data.investing} />
      <ActivitySection title="재무활동 현금흐름" act={data.financing} />
    </div>
  );
}

function SummaryCard({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  const positive = value >= 0;
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div
        className={`mt-1 font-semibold ${strong ? "text-lg" : "text-base"} ${
          positive ? (strong ? "text-indigo-600" : "text-slate-700") : "text-red-600"
        }`}
      >
        {signed(value)}
      </div>
    </div>
  );
}

function ActivitySection({ title, act }: { title: string; act: CashFlowActivity }) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <span className="text-[12px] font-semibold text-slate-700">{title}</span>
        <span className={`text-[13px] font-semibold ${act.net >= 0 ? "text-indigo-600" : "text-red-600"}`}>
          {signed(act.net)}
        </span>
      </div>
      <table className="min-w-full divide-y divide-slate-100 text-[12px]">
        <thead>
          <tr className="bg-slate-50">
            <th className="px-4 py-2 text-left text-[11px] font-medium text-slate-400">코드</th>
            <th className="px-4 py-2 text-left text-[11px] font-medium text-slate-400">상대계정</th>
            <th className="px-4 py-2 text-right text-[11px] font-medium text-slate-400">현금효과</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50">
          {act.lines.length === 0 ? (
            <tr>
              <td colSpan={3} className="px-4 py-4 text-center text-slate-400">
                내역 없음
              </td>
            </tr>
          ) : (
            act.lines.map((l) => (
              <tr key={l.account_code} className="hover:bg-slate-50">
                <td className="px-4 py-2 font-mono text-slate-500">{l.account_code}</td>
                <td className="px-4 py-2 text-slate-700">{l.account_name}</td>
                <td
                  className={`px-4 py-2 text-right ${
                    l.amount >= 0 ? "text-emerald-600" : "text-red-600"
                  }`}
                >
                  {signed(l.amount)}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
