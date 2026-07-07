"use client";

import { useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import {
  useReconciliation,
  type ReconAccount,
  type ReconPendingItem,
} from "@/lib/hooks/useReconciliation";
import { formatKRW } from "@/lib/format";

const won = (v: string | number) => formatKRW(Number(v));
const today = () => new Date().toISOString().slice(0, 10);

export default function ReconciliationPage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const [asOf, setAsOf] = useState(today());
  const { data, isLoading } = useReconciliation(selectedDbId, asOf);

  if (selectedDbId == null) {
    return (
      <div className="flex h-64 items-center justify-center text-[14px] text-slate-400">
        상단에서 업체를 선택하세요.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-[12px] text-slate-500">
          기준일
          <input
            type="date"
            value={asOf}
            onChange={(e) => setAsOf(e.target.value)}
            className="ml-1 rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
          />
        </label>
        <span className="text-[13px] font-semibold text-slate-700">{companyName}</span>
        <span className="text-[12px] text-slate-400">잔액대사 (장부 vs 실제)</span>
      </div>

      {isLoading && <p className="text-[13px] text-slate-400">대사 중…</p>}

      {data && (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ReconCard acc={data.bank} />
            <ReconCard acc={data.cash} />
          </div>

          {/* 미반영(미전기) 통장 거래 */}
          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-4 py-2.5 text-[13px] font-medium text-slate-700">
              장부 미반영 통장 거래 ({data.pending_items.length}건)
              <span className="ml-2 text-[11px] font-normal text-slate-400">
                — 통장에는 있으나 아직 전표화되지 않아 차이를 만드는 거래
              </span>
            </div>
            <table className="w-full text-left text-[12px]">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] uppercase text-slate-400">
                  <th className="px-4 py-2 font-medium">거래일</th>
                  <th className="px-4 py-2 font-medium">내용</th>
                  <th className="px-4 py-2 text-right font-medium">출금</th>
                  <th className="px-4 py-2 text-right font-medium">입금</th>
                </tr>
              </thead>
              <tbody>
                {data.pending_items.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                      미반영 거래가 없습니다. (통장·카드에서 전표 반영을 완료했습니다)
                    </td>
                  </tr>
                ) : (
                  data.pending_items.map((it, i) => <PendingRow key={i} it={it} />)
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function ReconCard({ acc }: { acc: ReconAccount }) {
  const diff = Number(acc.difference);
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center gap-2">
        <h3 className="text-[14px] font-semibold text-slate-700">
          {acc.account_name} <span className="text-[12px] text-slate-400">({acc.account_code})</span>
        </h3>
        <span
          className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-medium ${
            acc.reconciled ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
          }`}
        >
          {acc.reconciled ? "✓ 일치" : "불일치"}
        </span>
      </div>
      <table className="w-full text-[13px]">
        <tbody>
          <tr className="border-t border-slate-100">
            <td className="py-1.5 text-slate-500">장부 잔액 (전표)</td>
            <td className="py-1.5 text-right tabular-nums text-slate-700">{won(acc.ledger_balance)}</td>
          </tr>
          <tr className="border-t border-slate-100">
            <td className="py-1.5 text-slate-500">{acc.actual_label}</td>
            <td className="py-1.5 text-right tabular-nums text-slate-700">{won(acc.actual_balance)}</td>
          </tr>
          <tr className="border-t border-slate-200">
            <td className="py-2 font-medium text-slate-600">차이 (실제 − 장부)</td>
            <td
              className={`py-2 text-right text-[15px] font-bold tabular-nums ${
                diff === 0 ? "text-emerald-600" : "text-rose-600"
              }`}
            >
              {diff > 0 ? "+" : ""}
              {won(acc.difference)}
            </td>
          </tr>
        </tbody>
      </table>
      {acc.pending_count > 0 && (
        <p className="mt-2 text-[12px] text-slate-500">
          미반영 통장거래 {acc.pending_count}건 (순액 {won(acc.pending_net)}) — 이 거래를 전표 반영하면 차이가 해소됩니다.
        </p>
      )}
    </div>
  );
}

function PendingRow({ it }: { it: ReconPendingItem }) {
  return (
    <tr className="border-b border-slate-50">
      <td className="px-4 py-2 text-slate-700">{it.transaction_date}</td>
      <td className="px-4 py-2 text-slate-600">{it.description ?? "—"}</td>
      <td className="px-4 py-2 text-right tabular-nums text-rose-600">
        {Number(it.debit) > 0 ? won(it.debit) : "—"}
      </td>
      <td className="px-4 py-2 text-right tabular-nums text-emerald-600">
        {Number(it.credit) > 0 ? won(it.credit) : "—"}
      </td>
    </tr>
  );
}
