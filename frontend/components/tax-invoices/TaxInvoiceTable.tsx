"use client";

import { type TaxInvoice } from "@/lib/hooks/useTaxInvoices";
import { formatKRW } from "@/lib/format";

const STATUS_BADGE: Record<string, string> = {
  DRAFT: "bg-gray-50 text-gray-600",
  ISSUED: "bg-green-50 text-green-700",
};

export default function TaxInvoiceTable({
  invoices,
  loading,
  onDelete,
}: {
  invoices: TaxInvoice[];
  loading?: boolean;
  onDelete: (id: number) => void;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-4 py-3 text-[13px] font-medium text-slate-700">
        세금계산서 목록
      </div>
      <table className="w-full text-left">
        <thead>
          <tr className="border-b border-slate-100 text-[11px] uppercase text-slate-400">
            <th className="px-3 py-2">일자</th>
            <th className="px-3 py-2">구분</th>
            <th className="px-3 py-2">거래처</th>
            <th className="px-3 py-2 text-right">공급가</th>
            <th className="px-3 py-2 text-right">세액</th>
            <th className="px-3 py-2 text-right">합계</th>
            <th className="px-3 py-2">상태</th>
            <th className="px-3 py-2"></th>
          </tr>
        </thead>
        <tbody className="text-[12px] text-slate-700">
          {invoices.length === 0 ? (
            <tr>
              <td colSpan={8} className="px-3 py-10 text-center text-slate-400">
                {loading ? "불러오는 중…" : "세금계산서가 없습니다."}
              </td>
            </tr>
          ) : (
            invoices.map((inv) => (
              <tr key={inv.id} className="border-b border-slate-50">
                <td className="px-3 py-2">{inv.issue_date}</td>
                <td className="px-3 py-2">
                  {inv.invoice_type === "ISSUE" ? "매출" : "매입"} /{" "}
                  {inv.trade_type === "TAXABLE"
                    ? "과세"
                    : inv.trade_type === "ZERO"
                    ? "영세"
                    : "면세"}
                </td>
                <td className="px-3 py-2">{inv.counterpart_name ?? "—"}</td>
                <td className="px-3 py-2 text-right">{formatKRW(Number(inv.supply_amount))}</td>
                <td className="px-3 py-2 text-right">{formatKRW(Number(inv.tax_amount))}</td>
                <td className="px-3 py-2 text-right font-medium">
                  {formatKRW(Number(inv.total_amount))}
                </td>
                <td className="px-3 py-2">
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      STATUS_BADGE[inv.status] ?? "bg-gray-50 text-gray-600"
                    }`}
                  >
                    {inv.status}
                  </span>
                </td>
                <td className="px-3 py-2 text-right">
                  {inv.status === "DRAFT" && (
                    <button
                      onClick={() => onDelete(inv.id)}
                      className="text-[11px] text-red-600 hover:underline"
                    >
                      삭제
                    </button>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
