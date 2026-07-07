"use client";

import { useEffect, useState } from "react";
import { useUpdateFund, type Currency, type Direction, type FundTxn } from "@/lib/hooks/useFund";
import { useFundCategories } from "@/lib/hooks/useFundCategories";
import CategorySelect from "@/components/fund/CategorySelect";
import { useFundCurrencies } from "@/lib/hooks/useFundCurrencies";
import { currencyDecimals, sanitizeAmount, formatAmount } from "@/lib/amount";
import RecurringModal from "@/components/fund/RecurringModal";

const RECURRING_TAG = "정기결제";

const CUSTOM = "__custom__";

interface Props {
  txn: FundTxn | null; // null = 닫힘
  onClose: () => void;
}

export default function FundEditModal({ txn, onClose }: Props) {
  const update = useUpdateFund();
  const { data: categories = [] } = useFundCategories(txn?.company_id);
  const { data: currencies = [] } = useFundCurrencies(txn?.company_id);
  const [form, setForm] = useState({
    txn_date: "",
    txn_time: "",
    accrual_date: "",
    currency: "KRW" as Currency,
    direction: "IN" as Direction,
    amount: "",
    category: "",
    counterparty: "",
    description: "",
    tags: "",
  });
  const [customCat, setCustomCat] = useState(false);
  const [error, setError] = useState("");
  const [showRecurring, setShowRecurring] = useState(false);

  useEffect(() => {
    if (txn) {
      const cat = txn.category ?? "";
      const known = categories.some((c) => c.name === cat);
      setCustomCat(!!cat && !known);
      setForm({
        txn_date: txn.txn_date,
        txn_time: (txn.txn_time ?? "").slice(0, 5), // HH:MM
        accrual_date: txn.accrual_date ?? txn.txn_date,
        currency: txn.currency,
        direction: txn.direction,
        amount: String(Number(txn.amount)),
        category: cat,
        counterparty: txn.counterparty ?? "",
        description: txn.description ?? "",
        tags: (txn.tags ?? []).join(", "),
      });
      setError("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txn]);

  if (!txn) return null;

  const set = (k: keyof typeof form, v: string) => setForm((p) => ({ ...p, [k]: v }));

  const decimals = currencyDecimals(currencies, form.currency);
  const onCurrency = (code: string) =>
    setForm((p) => ({ ...p, currency: code, amount: sanitizeAmount(p.amount, currencyDecimals(currencies, code)) }));

  const parseTags = (s: string) => Array.from(new Set(s.split(",").map((t) => t.trim()).filter(Boolean)));
  const hasRecurringTag = parseTags(form.tags).includes(RECURRING_TAG);
  function toggleRecurringTag() {
    const tags = parseTags(form.tags);
    const next = hasRecurringTag ? tags.filter((t) => t !== RECURRING_TAG) : [...tags, RECURRING_TAG];
    set("tags", next.join(", "));
  }

  function onSelectCategory(v: string) {
    if (v === CUSTOM) {
      setCustomCat(true);
      set("category", "");
    } else {
      setCustomCat(false);
      set("category", v);
    }
  }

  async function save() {
    setError("");
    const amt = Number(form.amount);
    if (!amt || amt <= 0) return setError("금액을 입력하세요.");
    try {
      await update.mutateAsync({
        id: txn!.id,
        patch: {
          txn_date: form.txn_date,
          txn_time: form.txn_time || null, // 시간 유지(비우면 삭제)
          accrual_date: form.accrual_date || form.txn_date,
          currency: form.currency,
          direction: form.direction,
          amount: amt,
          category: form.category.trim() || null,
          counterparty: form.counterparty.trim() || null,
          description: form.description.trim() || null,
          tags: parseTags(form.tags),
        },
      });
      onClose();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "수정 실패");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">입출금 수정</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] text-slate-500">입출금일</label>
              <input type="date" value={form.txn_date} onChange={(e) => set("txn_date", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
            </div>
            <div>
              <label className="block text-[12px] text-slate-500">시간</label>
              <input type="time" value={form.txn_time} onChange={(e) => set("txn_time", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
            </div>
            <div>
              <label className="block text-[12px] text-slate-500">귀속일</label>
              <input type="date" value={form.accrual_date} onChange={(e) => set("accrual_date", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
            </div>
            <div>
              <label className="block text-[12px] text-slate-500">통화</label>
              <select value={form.currency} onChange={(e) => onCurrency(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
                {currencies.map((c) => <option key={c.id} value={c.code}>{c.label} ({c.code})</option>)}
                {!currencies.some((c) => c.code === form.currency) && form.currency && (
                  <option value={form.currency}>{form.currency}</option>
                )}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[12px] text-slate-500">구분</label>
            <div className="mt-1 flex gap-1">
              <button type="button" onClick={() => set("direction", "IN")} className={`flex-1 rounded-md border px-2 py-1.5 text-[13px] font-medium ${form.direction === "IN" ? "border-green-500 bg-green-50 text-green-700" : "border-slate-300 text-slate-500"}`}>입금</button>
              <button type="button" onClick={() => set("direction", "OUT")} className={`flex-1 rounded-md border px-2 py-1.5 text-[13px] font-medium ${form.direction === "OUT" ? "border-red-500 bg-red-50 text-red-600" : "border-slate-300 text-slate-500"}`}>출금</button>
            </div>
          </div>
          <div>
            <label className="block text-[12px] text-slate-500">금액</label>
            <input inputMode="decimal" value={formatAmount(form.amount, decimals)} onChange={(e) => set("amount", sanitizeAmount(e.target.value, decimals))} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-right text-[13px]" />
          </div>
          <div>
            <label className="block text-[12px] text-slate-500">항목</label>
            <div className="mt-1">
              <CategorySelect
                value={customCat ? "" : form.category}
                categories={categories}
                onChange={(v) => onSelectCategory(v)}
                onCustom={() => onSelectCategory(CUSTOM)}
                className="border-slate-300 px-2 py-1.5 text-[13px]"
              />
            </div>
            {customCat && (
              <input value={form.category} onChange={(e) => set("category", e.target.value)} placeholder="항목 직접 입력" className="mt-1.5 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
            )}
          </div>
          <div>
            <label className="block text-[12px] text-slate-500">거래처/지갑</label>
            <input value={form.counterparty} onChange={(e) => set("counterparty", e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
          </div>
          <div>
            <label className="block text-[12px] text-slate-500">메모</label>
            <textarea value={form.description} onChange={(e) => set("description", e.target.value)} rows={2} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" placeholder="메모를 입력하세요" />
          </div>
          <div>
            <label className="block text-[12px] text-slate-500">태그</label>
            <div className="mt-1 flex items-center gap-2">
              <input value={form.tags} onChange={(e) => set("tags", e.target.value)} placeholder="쉼표로 구분 (예: 정기결제, 카드)" className="flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
              <button type="button" onClick={toggleRecurringTag} className={`shrink-0 rounded-md border px-2 py-1.5 text-[12px] ${hasRecurringTag ? "border-indigo-400 bg-indigo-50 text-indigo-700" : "border-slate-300 text-slate-500"}`} title="정기결제 태그 토글">
                {hasRecurringTag ? "✓ 정기결제" : "정기결제"}
              </button>
            </div>
            {hasRecurringTag && (
              <button type="button" onClick={() => setShowRecurring(true)} className="mt-1.5 text-[12px] text-indigo-600 hover:underline">
                이 거래로 정기결제 규칙 등록 → (예측에 반영)
              </button>
            )}
          </div>
          {error && <p className="text-[12px] text-red-600">{error}</p>}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50">취소</button>
          <button onClick={save} disabled={update.isPending} className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700 disabled:opacity-50">
            {update.isPending ? "저장 중..." : "저장"}
          </button>
        </div>
      </div>

      {showRecurring && txn && (
        <RecurringModal
          companyId={txn.company_id}
          prefill={{
            name: form.counterparty.trim() || form.category.trim() || "정기결제",
            direction: form.direction,
            currency: form.currency,
            amount: form.amount,
            category: form.category.trim() || null,
            counterparty: form.counterparty.trim() || null,
            source_txn_id: txn.id,
          }}
          onClose={() => setShowRecurring(false)}
        />
      )}
    </div>
  );
}
