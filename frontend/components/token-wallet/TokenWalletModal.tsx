"use client";

import { useEffect, useState } from "react";
import {
  useCreateTokenWallet,
  useUpdateTokenWallet,
  type TokenWallet,
} from "@/lib/hooks/useTokenWallet";
import { sanitizeAmount, formatAmount } from "@/lib/amount";

const TOKEN_DECIMALS = 8;
const TIER_OPTIONS = ["Tier1", "Tier2", "Tier3", "Tier4"];

interface Props {
  companyId: number;
  wallet: TokenWallet | null; // null = 신규 등록
  onClose: () => void;
}

export default function TokenWalletModal({ companyId, wallet, onClose }: Props) {
  const create = useCreateTokenWallet();
  const update = useUpdateTokenWallet();
  const saving = create.isPending || update.isPending;

  const [form, setForm] = useState({
    name: "",
    purpose: "",
    address: "",
    token_symbol: "TOKEN",
    tier: "",
    allocated_amount: "",
    burned_amount: "",
    opening_balance: "",
    lock_policy: "",
    monthly_unlock_amount: "",
    alloc_date: "",
    memo: "",
    is_active: true,
  });
  const [error, setError] = useState("");

  useEffect(() => {
    if (wallet) {
      setForm({
        name: wallet.name,
        purpose: wallet.purpose ?? "",
        address: wallet.address ?? "",
        token_symbol: wallet.token_symbol,
        tier: wallet.tier ?? "",
        allocated_amount: String(Number(wallet.allocated_amount)),
        burned_amount: String(Number(wallet.burned_amount)),
        opening_balance: String(Number(wallet.opening_balance)),
        lock_policy: wallet.lock_policy ?? "",
        monthly_unlock_amount: wallet.monthly_unlock_amount ? String(Number(wallet.monthly_unlock_amount)) : "",
        alloc_date: wallet.alloc_date ?? "",
        memo: wallet.memo ?? "",
        is_active: wallet.is_active,
      });
    } else {
      setForm({
        name: "", purpose: "", address: "", token_symbol: "TOKEN", tier: "",
        allocated_amount: "", burned_amount: "", opening_balance: "",
        lock_policy: "", monthly_unlock_amount: "", alloc_date: "", memo: "", is_active: true,
      });
    }
    setError("");
  }, [wallet]);

  const set = (k: keyof typeof form, v: string | boolean) => setForm((p) => ({ ...p, [k]: v }));

  async function save() {
    setError("");
    if (!form.name.trim()) return setError("지갑명을 입력하세요.");
    const payload = {
      company_id: companyId,
      name: form.name.trim(),
      purpose: form.purpose.trim() || null,
      address: form.address.trim() || null,
      token_symbol: form.token_symbol.trim() || "TOKEN",
      tier: form.tier.trim() || null,
      allocated_amount: form.allocated_amount ? Number(form.allocated_amount) : 0,
      burned_amount: form.burned_amount ? Number(form.burned_amount) : 0,
      opening_balance: form.opening_balance ? Number(form.opening_balance) : 0,
      lock_policy: form.lock_policy.trim() || null,
      monthly_unlock_amount: form.monthly_unlock_amount ? Number(form.monthly_unlock_amount) : null,
      alloc_date: form.alloc_date || null,
      memo: form.memo.trim() || null,
    };
    try {
      if (wallet) {
        await update.mutateAsync({ id: wallet.id, patch: { ...payload, is_active: form.is_active } });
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
          <h2 className="text-base font-semibold text-slate-800">{wallet ? "지갑 수정" : "지갑 등록"}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>
        <div className="max-h-[70vh] space-y-3 overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] text-slate-500">지갑명 *</label>
              <input value={form.name} onChange={(e) => set("name", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" placeholder="예: Ledger1" />
            </div>
            <div>
              <label className="block text-[12px] text-slate-500">Tier</label>
              <input value={form.tier} onChange={(e) => set("tier", e.target.value)} list="tier-options" className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" placeholder="예: Tier1" />
              <datalist id="tier-options">
                {TIER_OPTIONS.map((t) => <option key={t} value={t} />)}
              </datalist>
            </div>
          </div>
          <div>
            <label className="block text-[12px] text-slate-500">용도</label>
            <input value={form.purpose} onChange={(e) => set("purpose", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" placeholder="예: Marketing, 외부" />
          </div>
          <div>
            <label className="block text-[12px] text-slate-500">주소</label>
            <input value={form.address} onChange={(e) => set("address", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-[12px]" placeholder="0x..." />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] text-slate-500">토큰 심볼</label>
              <input value={form.token_symbol} onChange={(e) => set("token_symbol", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
            </div>
            <div>
              <label className="block text-[12px] text-slate-500">배분일자</label>
              <input type="date" value={form.alloc_date} onChange={(e) => set("alloc_date", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] text-slate-500">배분수량</label>
              <input inputMode="decimal" value={formatAmount(form.allocated_amount, TOKEN_DECIMALS)} onChange={(e) => set("allocated_amount", sanitizeAmount(e.target.value, TOKEN_DECIMALS))} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-right text-[13px]" />
            </div>
            <div>
              <label className="block text-[12px] text-slate-500">소각</label>
              <input inputMode="decimal" value={formatAmount(form.burned_amount, TOKEN_DECIMALS)} onChange={(e) => set("burned_amount", sanitizeAmount(e.target.value, TOKEN_DECIMALS))} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-right text-[13px]" />
            </div>
            <div>
              <label className="block text-[12px] text-slate-500">초기 잔고</label>
              <input inputMode="decimal" value={formatAmount(form.opening_balance, TOKEN_DECIMALS)} onChange={(e) => set("opening_balance", sanitizeAmount(e.target.value, TOKEN_DECIMALS))} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-right text-[13px]" title="등록 시점 잔고. 이후 잔고는 이체 내역으로 자동 계산됩니다." />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] text-slate-500">락정책</label>
              <input value={form.lock_policy} onChange={(e) => set("lock_policy", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" placeholder="예: 2026.03.04부터 매월 1/120씩 락해제" />
            </div>
            <div>
              <label className="block text-[12px] text-slate-500">매월 락해제 수량</label>
              <input inputMode="decimal" value={formatAmount(form.monthly_unlock_amount, TOKEN_DECIMALS)} onChange={(e) => set("monthly_unlock_amount", sanitizeAmount(e.target.value, TOKEN_DECIMALS))} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-right text-[13px]" />
            </div>
          </div>
          <div>
            <label className="block text-[12px] text-slate-500">메모</label>
            <textarea value={form.memo} onChange={(e) => set("memo", e.target.value)} rows={2} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
          </div>
          {wallet && (
            <label className="flex items-center gap-2 text-[12px] text-slate-600">
              <input type="checkbox" checked={form.is_active} onChange={(e) => set("is_active", e.target.checked)} />
              활성 지갑 (해제 시 목록에서 비활성 처리)
            </label>
          )}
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
