"use client";

import { useEffect, useState } from "react";
import {
  useCreateRecurring,
  useUpdateRecurring,
  type Period,
  type RecurringRule,
} from "@/lib/hooks/useRecurring";
import { useFundCurrencies } from "@/lib/hooks/useFundCurrencies";
import { currencyDecimals, sanitizeAmount, formatAmount } from "@/lib/amount";

export type RecurringPrefill = {
  name?: string;
  direction?: "IN" | "OUT";
  currency?: string;
  amount?: string | number;
  category?: string | null;
  counterparty?: string | null;
  period?: Period;
  anchor_day?: number | null;
  start_date?: string;
  source_txn_id?: number;
};

interface Props {
  companyId: number;
  rule?: RecurringRule | null; // 있으면 수정
  prefill?: RecurringPrefill; // 거래에서 등록 시
  onClose: () => void;
}

const today = () => new Date().toISOString().slice(0, 10);
const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"];

export default function RecurringModal({ companyId, rule, prefill, onClose }: Props) {
  const { data: currencies = [] } = useFundCurrencies(companyId);
  const create = useCreateRecurring();
  const update = useUpdateRecurring();
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    direction: "OUT" as "IN" | "OUT",
    currency: "KRW",
    amount: "",
    category: "",
    counterparty: "",
    period: "MONTHLY" as Period,
    anchor_day: "25",
    weekday: "0",
    start_date: today(),
    end_date: "",
  });

  useEffect(() => {
    if (rule) {
      setForm({
        name: rule.name,
        direction: rule.direction,
        currency: rule.currency,
        amount: String(Math.round(Number(rule.amount))),
        category: rule.category ?? "",
        counterparty: rule.counterparty ?? "",
        period: rule.period,
        anchor_day: String(rule.anchor_day ?? 25),
        weekday: String(rule.weekday ?? 0),
        start_date: rule.start_date,
        end_date: rule.end_date ?? "",
      });
    } else if (prefill) {
      setForm((p) => ({
        ...p,
        name: prefill.name ?? p.name,
        direction: prefill.direction ?? p.direction,
        currency: prefill.currency ?? p.currency,
        amount: prefill.amount != null ? String(Math.round(Number(prefill.amount))) : p.amount,
        category: prefill.category ?? p.category,
        counterparty: prefill.counterparty ?? p.counterparty,
        period: prefill.period ?? p.period,
        anchor_day: prefill.anchor_day != null ? String(prefill.anchor_day) : p.anchor_day,
        start_date: prefill.start_date ?? p.start_date,
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rule?.id]);

  const set = (k: keyof typeof form, v: string) => setForm((p) => ({ ...p, [k]: v }));
  const decimals = currencyDecimals(currencies, form.currency);
  // 통화 변경 시 소수자리에 맞게 금액 재정제(예: USD→KRW 시 소수점 제거)
  const onCurrency = (code: string) =>
    setForm((p) => ({ ...p, currency: code, amount: sanitizeAmount(p.amount, currencyDecimals(currencies, code)) }));

  async function save() {
    setError("");
    const amt = Number(form.amount);
    if (!form.name.trim()) return setError("이름을 입력하세요.");
    if (!amt || amt <= 0) return setError("금액을 입력하세요.");
    const payload = {
      company_id: companyId,
      name: form.name.trim(),
      direction: form.direction,
      currency: form.currency,
      amount: amt,
      category: form.category.trim() || null,
      counterparty: form.counterparty.trim() || null,
      period: form.period,
      anchor_day: form.period === "MONTHLY" ? Number(form.anchor_day) : null,
      weekday: form.period === "WEEKLY" ? Number(form.weekday) : null,
      start_date: form.start_date,
      end_date: form.end_date || null,
      source_txn_id: prefill?.source_txn_id ?? null,
    };
    try {
      if (rule) await update.mutateAsync({ id: rule.id, patch: payload });
      else await create.mutateAsync(payload);
      onClose();
    } catch (e) {
      setError((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "저장 실패");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">{rule ? "정기결제 수정" : "정기결제 등록"}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="block text-[12px] text-slate-500">이름</label>
            <input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="예: 사무실 임대료" className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] text-slate-500">구분</label>
              <div className="mt-1 flex gap-1">
                <button type="button" onClick={() => set("direction", "OUT")} className={`flex-1 rounded-md border px-2 py-1.5 text-[13px] ${form.direction === "OUT" ? "border-red-500 bg-red-50 text-red-600" : "border-slate-300 text-slate-500"}`}>지출</button>
                <button type="button" onClick={() => set("direction", "IN")} className={`flex-1 rounded-md border px-2 py-1.5 text-[13px] ${form.direction === "IN" ? "border-green-500 bg-green-50 text-green-700" : "border-slate-300 text-slate-500"}`}>수입</button>
              </div>
            </div>
            <div>
              <label className="block text-[12px] text-slate-500">통화</label>
              <select value={form.currency} onChange={(e) => onCurrency(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
                {currencies.map((c) => <option key={c.id} value={c.code}>{c.code}</option>)}
                {!currencies.some((c) => c.code === form.currency) && <option value={form.currency}>{form.currency}</option>}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[12px] text-slate-500">금액</label>
            <input inputMode="decimal" value={formatAmount(form.amount, decimals)} onChange={(e) => set("amount", sanitizeAmount(e.target.value, decimals))} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-right text-[13px]" />
            {decimals > 0 && <p className="mt-0.5 text-[10px] text-slate-400">소수점 {decimals}자리까지 입력 가능</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] text-slate-500">주기</label>
              <select value={form.period} onChange={(e) => set("period", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
                <option value="MONTHLY">매월</option>
                <option value="WEEKLY">매주</option>
                <option value="YEARLY">매년</option>
              </select>
            </div>
            <div>
              {form.period === "MONTHLY" && (
                <>
                  <label className="block text-[12px] text-slate-500">결제일(일)</label>
                  <input inputMode="numeric" value={form.anchor_day} onChange={(e) => set("anchor_day", e.target.value.replace(/[^0-9]/g, "").slice(0, 2))} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
                </>
              )}
              {form.period === "WEEKLY" && (
                <>
                  <label className="block text-[12px] text-slate-500">요일</label>
                  <select value={form.weekday} onChange={(e) => set("weekday", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
                    {WEEKDAYS.map((w, i) => <option key={i} value={i}>{w}</option>)}
                  </select>
                </>
              )}
              {form.period === "YEARLY" && (
                <>
                  <label className="block text-[12px] text-slate-500">기준일</label>
                  <div className="mt-1 px-2 py-1.5 text-[12px] text-slate-400">시작일의 월·일 기준</div>
                </>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] text-slate-500">시작일</label>
              <input type="date" value={form.start_date} onChange={(e) => set("start_date", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
            </div>
            <div>
              <label className="block text-[12px] text-slate-500">종료일(선택)</label>
              <input type="date" value={form.end_date} onChange={(e) => set("end_date", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
              <p className="mt-0.5 text-[10px] text-slate-400">비워두면 계속(무기한) 반복</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] text-slate-500">항목(선택)</label>
              <input value={form.category} onChange={(e) => set("category", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
            </div>
            <div>
              <label className="block text-[12px] text-slate-500">거래처(선택)</label>
              <input value={form.counterparty} onChange={(e) => set("counterparty", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
            </div>
          </div>
          {error && <p className="text-[12px] text-red-600">{error}</p>}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50">취소</button>
          <button onClick={save} disabled={create.isPending || update.isPending} className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700 disabled:opacity-50">저장</button>
        </div>
      </div>
    </div>
  );
}
