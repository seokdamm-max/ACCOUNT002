"use client";

import { useEffect, useState } from "react";
import {
  useCreateTokenTransfer,
  useUpdateTokenTransfer,
  type TokenTransfer,
  type TokenWallet,
} from "@/lib/hooks/useTokenWallet";
import { sanitizeAmount, formatAmount } from "@/lib/amount";

const TOKEN_DECIMALS = 8;
const EXTERNAL = "__external__";
const today = () => new Date().toISOString().slice(0, 10);

interface Props {
  companyId: number;
  wallets: TokenWallet[];
  transfer: TokenTransfer | null; // null = 신규 등록
  defaultWalletId?: number | null; // 특정 지갑에서 "＋ 이체 등록" 클릭 시 기본 출발 지갑
  onClose: () => void;
}

export default function TokenTransferModal({ companyId, wallets, transfer, defaultWalletId, onClose }: Props) {
  const create = useCreateTokenTransfer();
  const update = useUpdateTokenTransfer();
  const saving = create.isPending || update.isPending;

  const [form, setForm] = useState({
    txn_date: today(),
    token_symbol: "TOKEN",
    fromSel: EXTERNAL,
    fromExternal: "",
    toSel: EXTERNAL,
    toExternal: "",
    amount: "",
    reason: "",
    tx_hash: "",
    memo: "",
  });
  const [error, setError] = useState("");

  useEffect(() => {
    if (transfer) {
      setForm({
        txn_date: transfer.txn_date,
        token_symbol: transfer.token_symbol,
        fromSel: transfer.from_wallet_id != null ? String(transfer.from_wallet_id) : EXTERNAL,
        fromExternal: transfer.from_external ?? "",
        toSel: transfer.to_wallet_id != null ? String(transfer.to_wallet_id) : EXTERNAL,
        toExternal: transfer.to_external ?? "",
        amount: String(Number(transfer.amount)),
        reason: transfer.reason,
        tx_hash: transfer.tx_hash ?? "",
        memo: transfer.memo ?? "",
      });
    } else {
      setForm({
        txn_date: today(), token_symbol: "TOKEN",
        fromSel: defaultWalletId != null ? String(defaultWalletId) : EXTERNAL, fromExternal: "",
        toSel: EXTERNAL, toExternal: "",
        amount: "", reason: "", tx_hash: "", memo: "",
      });
    }
    setError("");
  }, [transfer, defaultWalletId]);

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((p) => ({ ...p, [k]: v }));

  async function save() {
    setError("");
    const amt = Number(form.amount);
    if (!amt || amt <= 0) return setError("수량을 입력하세요.");
    if (!form.reason.trim()) return setError("이동 사유를 입력하세요.");
    if (form.fromSel === EXTERNAL && !form.fromExternal.trim()) return setError("출발 지갑 또는 외부 출발지를 입력하세요.");
    if (form.toSel === EXTERNAL && !form.toExternal.trim()) return setError("도착 지갑 또는 외부 도착지를 입력하세요.");

    const payload = {
      company_id: companyId,
      token_symbol: form.token_symbol.trim() || "TOKEN",
      txn_date: form.txn_date,
      from_wallet_id: form.fromSel === EXTERNAL ? null : Number(form.fromSel),
      from_external: form.fromSel === EXTERNAL ? form.fromExternal.trim() : null,
      to_wallet_id: form.toSel === EXTERNAL ? null : Number(form.toSel),
      to_external: form.toSel === EXTERNAL ? form.toExternal.trim() : null,
      amount: amt,
      reason: form.reason.trim(),
      tx_hash: form.tx_hash.trim() || null,
      memo: form.memo.trim() || null,
    };
    try {
      if (transfer) {
        await update.mutateAsync({ id: transfer.id, patch: payload });
      } else {
        await create.mutateAsync(payload);
      }
      onClose();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "저장 중 오류가 발생했습니다.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">{transfer ? "이체 수정" : "토큰 이체 등록"}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>
        <div className="max-h-[70vh] space-y-3 overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] text-slate-500">일자 *</label>
              <input type="date" value={form.txn_date} onChange={(e) => set("txn_date", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
            </div>
            <div>
              <label className="block text-[12px] text-slate-500">토큰 심볼</label>
              <input value={form.token_symbol} onChange={(e) => set("token_symbol", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
            </div>
          </div>

          <div className="rounded-md border border-slate-200 p-2.5">
            <label className="block text-[12px] font-medium text-slate-600">출발</label>
            <select value={form.fromSel} onChange={(e) => set("fromSel", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
              <option value={EXTERNAL}>외부 (지갑 목록 외)</option>
              {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}{w.tier ? ` · ${w.tier}` : ""}</option>)}
            </select>
            {form.fromSel === EXTERNAL && (
              <input value={form.fromExternal} onChange={(e) => set("fromExternal", e.target.value)} placeholder="예: Binance, 거래소 입금 등" className="mt-1.5 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
            )}
          </div>

          <div className="rounded-md border border-slate-200 p-2.5">
            <label className="block text-[12px] font-medium text-slate-600">도착</label>
            <select value={form.toSel} onChange={(e) => set("toSel", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
              <option value={EXTERNAL}>외부 (지갑 목록 외)</option>
              {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}{w.tier ? ` · ${w.tier}` : ""}</option>)}
            </select>
            {form.toSel === EXTERNAL && (
              <input value={form.toExternal} onChange={(e) => set("toExternal", e.target.value)} placeholder="예: 마케팅대행사, 거래소 출금 등" className="mt-1.5 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
            )}
          </div>

          <div>
            <label className="block text-[12px] text-slate-500">수량 *</label>
            <input inputMode="decimal" value={formatAmount(form.amount, TOKEN_DECIMALS)} onChange={(e) => set("amount", sanitizeAmount(e.target.value, TOKEN_DECIMALS))} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-right text-[13px]" placeholder="0" />
          </div>
          <div>
            <label className="block text-[12px] text-slate-500">이동 사유 *</label>
            <input value={form.reason} onChange={(e) => set("reason", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" placeholder="예: 마케팅 대행사 정산, 거래소 유동성 공급 등" />
          </div>
          <div>
            <label className="block text-[12px] text-slate-500">트랜잭션 해시</label>
            <input value={form.tx_hash} onChange={(e) => set("tx_hash", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-[12px]" placeholder="0x... (선택)" />
          </div>
          <div>
            <label className="block text-[12px] text-slate-500">메모</label>
            <textarea value={form.memo} onChange={(e) => set("memo", e.target.value)} rows={2} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
          </div>
          {error && <p className="text-[12px] text-red-600">{error}</p>}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50">취소</button>
          <button onClick={save} disabled={saving} className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700 disabled:opacity-50">
            {saving ? "저장 중..." : "저장"}
          </button>
        </div>
      </div>
    </div>
  );
}
