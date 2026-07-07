"use client";

import { useState } from "react";
import {
  useFundCurrencies,
  useCreateFundCurrency,
  useDeleteFundCurrency,
  type FundCurrency,
} from "@/lib/hooks/useFundCurrencies";

const PRESETS = [
  { code: "EUR", label: "유로", symbol: "€", decimals: 2 },
  { code: "JPY", label: "엔화", symbol: "¥", decimals: 0 },
  { code: "CNY", label: "위안", symbol: "¥", decimals: 2 },
  { code: "BTC", label: "비트코인", symbol: "₿", decimals: 8 },
  { code: "ETH", label: "이더리움", symbol: "Ξ", decimals: 8 },
];

interface Props {
  companyId: number;
  onClose: () => void;
}

function errDetail(e: unknown): string {
  return (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "처리 실패";
}

export default function FundCurrencyModal({ companyId, onClose }: Props) {
  const { data: currencies = [] } = useFundCurrencies(companyId);
  const create = useCreateFundCurrency();
  const del = useDeleteFundCurrency();
  const [form, setForm] = useState({ code: "", label: "", symbol: "", decimals: "2" });
  const set = (k: keyof typeof form, v: string) => setForm((p) => ({ ...p, [k]: v }));

  async function add() {
    const code = form.code.trim().toUpperCase();
    if (!code) return alert("통화 코드를 입력하세요 (예: BTC).");
    if (!form.label.trim()) return alert("표시명을 입력하세요 (예: 비트코인).");
    if (currencies.some((c) => c.code === code)) return alert("이미 등록된 통화입니다.");
    try {
      await create.mutateAsync({
        company_id: companyId,
        code,
        label: form.label.trim(),
        symbol: form.symbol.trim() || null,
        decimals: Number(form.decimals) || 0,
        sort_order: 100 + currencies.length,
      });
      setForm({ code: "", label: "", symbol: "", decimals: "2" });
    } catch (e) {
      alert(errDetail(e));
    }
  }

  function loadPreset(code: string) {
    const p = PRESETS.find((x) => x.code === code);
    if (p) setForm({ code: p.code, label: p.label, symbol: p.symbol, decimals: String(p.decimals) });
  }

  async function remove(c: FundCurrency) {
    if (c.company_id === null) return alert("기본 통화(공통)는 삭제할 수 없습니다.");
    if (!confirm(`'${c.label}(${c.code})' 통화를 삭제하시겠습니까? (이미 입력된 거래는 그대로 남습니다)`)) return;
    try {
      await del.mutateAsync(c.id);
    } catch (e) {
      alert(errDetail(e));
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">화폐(통화) 등록</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>

        {/* 등록 폼 */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[12px] font-medium text-slate-600">새 통화</span>
            <select onChange={(e) => loadPreset(e.target.value)} value="" className="rounded-md border border-slate-300 px-2 py-1 text-[11px]">
              <option value="">프리셋…</option>
              {PRESETS.map((p) => <option key={p.code} value={p.code}>{p.label} ({p.code})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <Field label="코드"><input value={form.code} onChange={(e) => set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))} placeholder="BTC" className="inp" /></Field>
            <Field label="표시명"><input value={form.label} onChange={(e) => set("label", e.target.value)} placeholder="비트코인" className="inp" /></Field>
            <Field label="기호"><input value={form.symbol} onChange={(e) => set("symbol", e.target.value.slice(0, 4))} placeholder="₿" className="inp" /></Field>
            <Field label="소수자리"><input inputMode="numeric" value={form.decimals} onChange={(e) => set("decimals", e.target.value.replace(/[^0-9]/g, "").slice(0, 2))} className="inp text-right" /></Field>
          </div>
          <div className="mt-2 flex justify-end">
            <button onClick={add} disabled={create.isPending} className="rounded-md bg-indigo-600 px-3 py-1 text-[12px] text-white hover:bg-indigo-700 disabled:opacity-50">등록</button>
          </div>
        </div>

        {/* 목록 */}
        <div className="mt-3 max-h-64 space-y-1 overflow-y-auto">
          {currencies.map((c) => (
            <div key={c.id} className="flex items-center gap-2 rounded-md border border-slate-100 px-3 py-1.5 text-[13px]">
              <span className="w-8 text-center text-slate-500">{c.symbol ?? ""}</span>
              <span className="font-medium text-slate-700">{c.label}</span>
              <span className="text-[11px] text-slate-400">{c.code} · 소수 {c.decimals}{c.company_id === null && " · 기본"}</span>
              <button onClick={() => remove(c)} className="ml-auto text-[11px] text-slate-400 hover:text-rose-600">{c.company_id === null ? "" : "삭제"}</button>
            </div>
          ))}
        </div>

        <div className="mt-4 flex justify-end">
          <button onClick={onClose} className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50">닫기</button>
        </div>
      </div>
      <style jsx>{`
        :global(.inp) { margin-top: 3px; width: 100%; border-radius: 6px; border: 1px solid rgb(203 213 225); padding: 5px 6px; font-size: 12px; }
      `}</style>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-[11px] text-slate-500">{label}</label>
      {children}
    </div>
  );
}
