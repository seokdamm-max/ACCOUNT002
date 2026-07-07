"use client";

import { type BalanceSheetData } from "@/lib/hooks/useReports";

const fmt = (n: number) => n.toLocaleString("ko-KR") + "원";

interface Props {
  data: BalanceSheetData | null | undefined;
  loading: boolean;
}

export default function BalanceSheet({ data, loading }: Props) {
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
      {/* 요약 카드 */}
      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">자산 합계</div>
          <div className="mt-1 text-lg font-semibold text-indigo-600">
            {fmt(data.assets_total)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">부채 합계</div>
          <div className="mt-1 text-lg font-semibold text-red-500">
            {fmt(data.liabilities_total)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">자본 합계</div>
          <div className="mt-1 text-lg font-semibold text-green-600">
            {fmt(data.equity_total)}
          </div>
          {data.balanced && (
            <div className="mt-1 text-[10px] text-green-500">균형</div>
          )}
        </div>
      </div>

      <p className="text-[11px] text-slate-400">기준일: {data.as_of}</p>

      {/* 명세 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <BSSection title="자산" lines={data.asset_lines} total={data.assets_total} color="text-indigo-600" />
        <BSSection title="부채" lines={data.liability_lines} total={data.liabilities_total} color="text-red-500" />
        <BSSection title="자본" lines={data.equity_lines} total={data.equity_total} color="text-green-600" />
      </div>
    </div>
  );
}

function BSSection({
  title,
  lines,
  total,
  color,
}: {
  title: string;
  lines: { account_code: string; account_name: string; amount: number }[];
  total: number;
  color: string;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-[12px] font-semibold text-slate-700">
        {title}
      </div>
      <table className="min-w-full divide-y divide-slate-100 text-[12px]">
        <tbody className="divide-y divide-slate-50">
          {lines.length === 0 ? (
            <tr>
              <td colSpan={2} className="px-4 py-4 text-center text-slate-400">
                내역 없음
              </td>
            </tr>
          ) : (
            lines.map((l) => (
              <tr key={l.account_code} className="hover:bg-slate-50">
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
            <td className="px-4 py-2 text-[12px] font-semibold text-slate-600">합계</td>
            <td className={`px-4 py-2 text-right text-[13px] font-semibold ${color}`}>
              {total.toLocaleString("ko-KR")}원
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
