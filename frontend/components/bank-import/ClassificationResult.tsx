"use client";

import { useState } from "react";
import { useApply, useBatch, useConfirm, type BankTx } from "@/lib/hooks/useBankImport";
import { formatKRW } from "@/lib/format";

function ConfirmCell({
  tx,
  batchId,
}: {
  tx: BankTx;
  batchId: number;
}) {
  const [code, setCode] = useState(tx.confirmed_account_code ?? tx.ai_account_code ?? "");
  const confirm = useConfirm(batchId);
  return (
    <div className="flex items-center gap-1">
      <input
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="계정코드"
        className="w-24 rounded border border-slate-300 px-2 py-1 text-[12px]"
      />
      <button
        onClick={() => code && confirm.mutate({ txId: tx.id, accountCode: code })}
        disabled={tx.is_confirmed}
        className="rounded bg-indigo-600 px-2 py-1 text-[11px] text-white disabled:bg-slate-300"
      >
        {tx.is_confirmed ? "확정됨" : "확인"}
      </button>
    </div>
  );
}

export default function ClassificationResult({ batchId }: { batchId: number | null }) {
  const { data = [], isLoading } = useBatch(batchId);
  const apply = useApply(batchId);

  if (batchId === null) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white px-4 py-10 text-center text-[13px] text-slate-400">
        파일을 업로드하면 AI 분류 결과가 여기에 표시됩니다.
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <span className="text-[13px] font-medium text-slate-700">
          분류 결과 (배치 #{batchId})
        </span>
        <button
          onClick={() => apply.mutate()}
          className="rounded-md bg-green-600 px-3 py-1.5 text-[12px] font-medium text-white hover:bg-green-700"
        >
          전표 반영
        </button>
      </div>
      <table className="w-full text-left">
        <thead>
          <tr className="border-b border-slate-100 text-[11px] uppercase text-slate-400">
            <th className="px-3 py-2">일자</th>
            <th className="px-3 py-2">적요</th>
            <th className="px-3 py-2 text-right">출금</th>
            <th className="px-3 py-2 text-right">입금</th>
            <th className="px-3 py-2">AI 계정</th>
            <th className="px-3 py-2">신뢰도</th>
            <th className="px-3 py-2">확정</th>
          </tr>
        </thead>
        <tbody className="text-[12px] text-slate-700">
          {data.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-3 py-8 text-center text-slate-400">
                {isLoading ? "불러오는 중…" : "거래가 없습니다."}
              </td>
            </tr>
          ) : (
            data.map((tx) => (
              <tr key={tx.id} className="border-b border-slate-50">
                <td className="px-3 py-2">{tx.transaction_date}</td>
                <td className="px-3 py-2">{tx.description}</td>
                <td className="px-3 py-2 text-right">
                  {Number(tx.debit) > 0 ? formatKRW(Number(tx.debit)) : "—"}
                </td>
                <td className="px-3 py-2 text-right">
                  {Number(tx.credit) > 0 ? formatKRW(Number(tx.credit)) : "—"}
                </td>
                <td className="px-3 py-2">
                  {tx.ai_account_code
                    ? `${tx.ai_account_code} ${tx.ai_account_name ?? ""}`
                    : "—"}
                </td>
                <td className="px-3 py-2">
                  {tx.ai_confidence ? `${Math.round(Number(tx.ai_confidence) * 100)}%` : "—"}
                </td>
                <td className="px-3 py-2">
                  <ConfirmCell tx={tx} batchId={batchId} />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
