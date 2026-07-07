"use client";

import { useState } from "react";
import {
  useFundAccounts,
  useCreateFundAccount,
  useDeleteFundAccount,
  type FundAccount,
} from "@/lib/hooks/useFundAccounts";
import { useFundCurrencies } from "@/lib/hooks/useFundCurrencies";
import { useBankFormats } from "@/lib/hooks/useBankFormats";
import { BANK_OPTIONS, BANK_GROUPS } from "@/constants/banks";

const CUSTOM = "__custom__";

interface Props {
  companyId: number;
  onClose: () => void;
}

function errDetail(e: unknown): string {
  return (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "처리 실패";
}

export default function FundAccountModal({ companyId, onClose }: Props) {
  const { data: accounts = [] } = useFundAccounts(companyId);
  const { data: currencies = [] } = useFundCurrencies(companyId);
  const { data: bankFormats = [] } = useBankFormats();
  const create = useCreateFundAccount();
  const del = useDeleteFundAccount();
  const [form, setForm] = useState({ name: "", bank_name: "", account_no: "", currency: "KRW", bank_format_id: "" as number | "" });
  const [customBank, setCustomBank] = useState(false);
  const set = (k: keyof typeof form, v: string | number) => setForm((p) => ({ ...p, [k]: v }));

  async function add() {
    if (!form.name.trim()) return alert("계좌 별칭을 입력하세요 (예: 국민 외화).");
    try {
      await create.mutateAsync({
        company_id: companyId,
        name: form.name.trim(),
        bank_name: form.bank_name.trim() || null,
        account_no: form.account_no.trim() || null,
        currency: form.currency || "KRW",
        bank_format_id: form.bank_format_id === "" ? null : form.bank_format_id,
        sort_order: 100 + accounts.length,
      });
      setForm({ name: "", bank_name: "", account_no: "", currency: form.currency, bank_format_id: "" });
    } catch (e) {
      alert(errDetail(e));
    }
  }

  async function remove(a: FundAccount) {
    if (!confirm(`'${a.name}' 계좌를 삭제하시겠습니까? (연결된 거래는 '계좌 미지정'으로 남습니다)`)) return;
    try {
      await del.mutateAsync(a.id);
    } catch (e) {
      alert(errDetail(e));
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">계좌(통장) 관리</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>

        <p className="mb-3 text-[11px] text-slate-400">
          한 업체가 계좌를 여러 개(국민 일반, 국민 외화, 신한 운영 등) 가질 때 계좌별로 분리·잔액집계합니다.
          가져오기 시 계좌를 선택하면 그 계좌 통화·연결 양식으로 적재됩니다.
        </p>

        {/* 등록 폼 */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="mb-2 text-[12px] font-medium text-slate-600">새 계좌</div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="별칭*"><input value={form.name} onChange={(e) => set("name", e.target.value.slice(0, 50))} placeholder="국민 외화" className="inp" /></Field>
            <Field label="은행">
              <select
                value={customBank ? CUSTOM : form.bank_name}
                onChange={(e) => {
                  if (e.target.value === CUSTOM) { setCustomBank(true); set("bank_name", ""); }
                  else { setCustomBank(false); set("bank_name", e.target.value); }
                }}
                className="inp"
              >
                <option value="">은행 선택</option>
                {BANK_GROUPS.map((g) => (
                  <optgroup key={g} label={g}>
                    {BANK_OPTIONS.filter((b) => b.group === g).map((b) => (
                      <option key={b.code} value={b.code === "003x" ? CUSTOM : b.label}>{b.label}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </Field>
            {customBank && (
              <Field label="은행명 직접 입력"><input value={form.bank_name} onChange={(e) => set("bank_name", e.target.value.slice(0, 50))} placeholder="예: OO저축은행" className="inp" /></Field>
            )}
            <Field label="계좌번호(표시용)"><input value={form.account_no} onChange={(e) => set("account_no", e.target.value.slice(0, 50))} placeholder="123-45-6789" className="inp" /></Field>
            <Field label="통화">
              <select value={form.currency} onChange={(e) => set("currency", e.target.value)} className="inp">
                {currencies.length === 0 && <option value="KRW">KRW</option>}
                {currencies.map((c) => <option key={c.id} value={c.code}>{c.label} ({c.code})</option>)}
              </select>
            </Field>
            <Field label="은행 양식(선택)">
              <select value={form.bank_format_id} onChange={(e) => set("bank_format_id", e.target.value === "" ? "" : Number(e.target.value))} className="inp">
                <option value="">자동 인식</option>
                {bankFormats.map((f) => <option key={f.id} value={f.id}>{f.bank_name} ({f.default_currency})</option>)}
              </select>
            </Field>
          </div>
          <div className="mt-2 flex justify-end">
            <button onClick={add} disabled={create.isPending} className="rounded-md bg-sky-600 px-3 py-1 text-[12px] text-white hover:bg-sky-700 disabled:opacity-50">등록</button>
          </div>
        </div>

        {/* 목록 */}
        <div className="mt-3 max-h-64 space-y-1 overflow-y-auto">
          {accounts.length === 0 ? (
            <div className="py-6 text-center text-[12px] text-slate-400">등록된 계좌가 없습니다.</div>
          ) : (
            accounts.map((a) => (
              <div key={a.id} className="flex items-center gap-2 rounded-md border border-slate-100 px-3 py-1.5 text-[13px]">
                <span className="font-medium text-slate-700">{a.name}</span>
                <span className="rounded bg-slate-100 px-1 text-[10px] text-slate-500">{a.currency}</span>
                <span className="text-[11px] text-slate-400">{[a.bank_name, a.account_no].filter(Boolean).join(" · ")}</span>
                <button onClick={() => remove(a)} className="ml-auto text-[11px] text-slate-400 hover:text-rose-600">삭제</button>
              </div>
            ))
          )}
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
