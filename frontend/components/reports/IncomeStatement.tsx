"use client";

import { type IncomeStatementData } from "@/lib/hooks/useReports";

const fmt = (n: number) => n.toLocaleString("ko-KR") + "원";

interface Props {
  data: IncomeStatementData | null | undefined;
  loading: boolean;
}

export default function IncomeStatement({ data, loading }: Props) {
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

  const netPositive = data.net_income >= 0;

  return (
    <div className="space-y-4">
      {/* 요약 카드 */}
      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">총 수익</div>
          <div className="mt-1 text-lg font-semibold text-green-600">
            {fmt(data.revenue_total)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">총 비용</div>
          <div className="mt-1 text-lg font-semibold text-red-500">
            {fmt(data.expense_total)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">당기순이익</div>
          <div
            className={`mt-1 text-lg font-semibold ${
              netPositive ? "text-indigo-600" : "text-red-600"
            }`}
          >
            {fmt(data.net_income)}
          </div>
        </div>
      </div>

      {/* 명세 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ReportSection title="수익 명세" lines={data.revenue_lines} totalColor="text-green-600" />
        <ReportSection title="비용 명세" lines={data.expense_lines} totalColor="text-red-500" />
      </div>
    </div>
  );
}

function ReportSection({
  title,
  lines,
  totalColor,
}: {
  title: string;
  lines: { account_code: string; account_name: string; amount: number }[];
  totalColor: string;
}) {
  const total = lines.reduce((s, l) => s + l.amount, 0);
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-[12px] font-semibold text-slate-700">
        {title}
      </div>
      <table className="min-w-full divide-y divide-slate-100 text-[12px]">
        <thead>
          <tr className="bg-slate-50">
            <th className="px-4 py-2 text-left text-[11px] font-medium text-slate-400">코드</th>
            <th className="px-4 py-2 text-left text-[11px] font-medium text-slate-400">계정명</th>
            <th className="px-4 py-2 text-right text-[11px] font-medium text-slate-400">금액</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50">
          {lines.length === 0 ? (
            <tr>
              <td colSpan={3} className="px-4 py-4 text-center text-slate-400">
                내역 없음
              </td>
            </tr>
          ) : (
            lines.map((l) => (
              <tr key={l.account_code} className="hover:bg-slate-50">
                <td className="px-4 py-2 font-mono text-slate-500">{l.account_code}</td>
                <td className="px-4 py-2 text-slate-700">{l.account_name}</td>
                <td className="px-4 py-2 text-right text-slate-700">
                  {l.amount.toLocaleString("ko-KR")}원
                </td>
              </tr>
            ))
          )}
        </tbody>
        <tfoot>
          <tr className="border-t border-slate-200 bg-slate-50">
            <td colSpan={2} className="px-4 py-2 text-[12px] font-semibold text-slate-600">
              합계
            </td>
            <td className={`px-4 py-2 text-right text-[13px] font-semibold ${totalColor}`}>
              {total.toLocaleString("ko-KR")}원
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
