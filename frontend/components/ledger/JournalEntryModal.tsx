"use client";

import { useState } from "react";
import MoneyInput from "@/components/ui/MoneyInput";
import { useCreateJournal, type Account } from "@/lib/hooks/useLedger";

interface Props {
  open: boolean;
  onClose: () => void;
  companyId: number;
  accounts: Account[];
}

type LineState = { account_code: string; account_name: string; debit: string; credit: string };

const emptyLine = (): LineState => ({ account_code: "", account_name: "", debit: "", credit: "" });
const today = () => new Date().toISOString().slice(0, 10);
const won = (n: number) => n.toLocaleString("en-US");

export default function JournalEntryModal({ open, onClose, companyId, accounts }: Props) {
  const [entryDate, setEntryDate] = useState(today());
  const [description, setDescription] = useState("");
  const [lines, setLines] = useState<LineState[]>([emptyLine(), emptyLine()]);
  const [error, setError] = useState("");
  const create = useCreateJournal();

  if (!open) return null;

  const setLine = (i: number, patch: Partial<LineState>) =>
    setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  function pickAccount(i: number, code: string) {
    const a = accounts.find((x) => x.account_code === code);
    setLine(i, { account_code: code, account_name: a?.account_name ?? "" });
  }

  const debitSum = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const creditSum = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
  const balanced = debitSum === creditSum && debitSum > 0;

  function reset() {
    setEntryDate(today());
    setDescription("");
    setLines([emptyLine(), emptyLine()]);
    setError("");
  }

  async function submit() {
    setError("");
    const valid = lines.filter((l) => l.account_code && (Number(l.debit) || Number(l.credit)));
    if (valid.length < 2) return setError("계정과 금액이 있는 분개가 2줄 이상이어야 합니다.");
    if (!balanced) return setError("차변 합계와 대변 합계가 일치해야 합니다.");
    try {
      await create.mutateAsync({
        company_id: companyId,
        entry_date: entryDate,
        description: description.trim() || undefined,
        lines: valid.map((l) => ({
          account_code: l.account_code,
          account_name: l.account_name,
          debit: Number(l.debit) || 0,
          credit: Number(l.credit) || 0,
        })),
      });
      reset();
      onClose();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg ?? "저장 중 오류가 발생했습니다.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">전표 입력 (복식부기)</h2>
          <button onClick={() => { reset(); onClose(); }} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>

        <div className="mb-3 grid grid-cols-3 gap-3">
          <div>
            <label className="block text-[12px] text-slate-500">일자</label>
            <input
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
            />
          </div>
          <div className="col-span-2">
            <label className="block text-[12px] text-slate-500">적요</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="(선택)"
              className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
            />
          </div>
        </div>

        {/* 분개 라인 */}
        <div className="flex-1 overflow-y-auto rounded-lg border border-slate-200">
          <table className="min-w-full text-[12px]">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="px-2 py-1.5 font-medium">계정과목</th>
                <th className="px-2 py-1.5 font-medium text-right">차변</th>
                <th className="px-2 py-1.5 font-medium text-right">대변</th>
                <th className="px-2 py-1.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lines.map((l, i) => (
                <tr key={i}>
                  <td className="px-2 py-1">
                    <select
                      value={l.account_code}
                      onChange={(e) => pickAccount(i, e.target.value)}
                      className="w-full rounded border border-slate-300 px-1.5 py-1 text-[12px]"
                    >
                      <option value="">계정 선택</option>
                      {accounts.map((a) => (
                        <option key={a.id} value={a.account_code}>
                          {a.account_code} {a.account_name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-1">
                    <MoneyInput
                      value={l.debit}
                      onChange={(v) => setLine(i, { debit: v, credit: v ? "" : l.credit })}
                      className="w-28 rounded border border-slate-300 px-1.5 py-1 text-right text-[12px]"
                    />
                  </td>
                  <td className="px-2 py-1">
                    <MoneyInput
                      value={l.credit}
                      onChange={(v) => setLine(i, { credit: v, debit: v ? "" : l.debit })}
                      className="w-28 rounded border border-slate-300 px-1.5 py-1 text-right text-[12px]"
                    />
                  </td>
                  <td className="px-2 py-1 text-right">
                    {lines.length > 2 && (
                      <button
                        onClick={() => setLines((p) => p.filter((_, idx) => idx !== i))}
                        className="text-slate-400 hover:text-red-500"
                      >
                        ✕
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <button
          onClick={() => setLines((p) => [...p, emptyLine()])}
          className="mt-2 self-start text-[12px] text-indigo-600 hover:underline"
        >
          + 분개 추가
        </button>

        {/* 합계 */}
        <div className="mt-3 flex items-center justify-end gap-6 border-t border-slate-100 pt-2 text-[13px]">
          <span className="text-slate-500">차변 <b className="text-slate-800">{won(debitSum)}</b></span>
          <span className="text-slate-500">대변 <b className="text-slate-800">{won(creditSum)}</b></span>
          <span className={balanced ? "text-green-600" : "text-red-500"}>
            차이 {won(debitSum - creditSum)} {balanced ? "✓ 균형" : "✗ 불균형"}
          </span>
        </div>

        {error && <p className="mt-2 text-[12px] text-red-600">{error}</p>}

        <div className="mt-4 flex justify-end gap-2">
          <button
            onClick={() => { reset(); onClose(); }}
            className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50"
          >
            취소
          </button>
          <button
            onClick={submit}
            disabled={create.isPending || !balanced}
            className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {create.isPending ? "저장 중..." : "전표 저장"}
          </button>
        </div>
      </div>
    </div>
  );
}
