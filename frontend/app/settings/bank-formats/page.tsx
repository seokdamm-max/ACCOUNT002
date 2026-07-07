"use client";

import { useState } from "react";
import {
  useBankFormats,
  useCreateBankFormat,
  useUpdateBankFormat,
  useDeleteBankFormat,
  type BankFormat,
  type BankFormatInput,
} from "@/lib/hooks/useBankFormats";

type Currency = "KRW" | "USD" | "USDT";

const EMPTY: BankFormatInput = {
  bank_name: "",
  default_currency: "KRW",
  header_keyword: "",
  col_date: "",
  col_in: "",
  col_out: "",
  col_amount: "",
  col_direction: "",
  col_counterparty: "",
  col_memo: "",
  col_currency: "",
};

// 자주 쓰는 은행 프리셋(헤더 텍스트 일부일치). 필요 시 수정해서 등록.
const PRESETS: Record<string, BankFormatInput> = {
  "국민은행 (입출금)": {
    ...EMPTY, bank_name: "국민은행", default_currency: "KRW", header_keyword: "거래일시",
    col_date: "거래일시", col_in: "입금액", col_out: "출금액", col_counterparty: "보낸분", col_memo: "메모",
  },
  "국민은행 (외환)": {
    ...EMPTY, bank_name: "국민은행 외환", default_currency: "USD", header_keyword: "거래일시",
    col_date: "거래일시", col_amount: "거래외화금액", col_direction: "거래구분", col_counterparty: "통장적요", col_currency: "통화",
  },
  "신한은행": {
    ...EMPTY, bank_name: "신한은행", default_currency: "KRW",
    col_date: "거래일", col_in: "맡기신금액", col_out: "찾으신금액", col_counterparty: "적요", col_memo: "메모",
  },
  "우리은행": {
    ...EMPTY, bank_name: "우리은행", default_currency: "KRW",
    col_date: "거래일자", col_in: "입금", col_out: "출금", col_counterparty: "기재내용",
  },
  "하나은행": {
    ...EMPTY, bank_name: "하나은행", default_currency: "KRW",
    col_date: "거래일시", col_in: "입금금액", col_out: "출금금액", col_counterparty: "적요",
  },
  "농협은행": {
    ...EMPTY, bank_name: "농협은행", default_currency: "KRW",
    col_date: "거래일자", col_in: "입금금액", col_out: "출금금액", col_counterparty: "거래내용",
  },
};

function errDetail(e: unknown): string {
  return (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "처리 실패";
}

export default function BankFormatsPage() {
  const { data: formats = [] } = useBankFormats();
  const create = useCreateBankFormat();
  const update = useUpdateBankFormat();
  const del = useDeleteBankFormat();

  const [form, setForm] = useState<BankFormatInput>(EMPTY);
  const [editId, setEditId] = useState<number | null>(null);
  const set = (k: keyof BankFormatInput, v: string) => setForm((p) => ({ ...p, [k]: v }));

  function loadPreset(name: string) {
    if (PRESETS[name]) {
      setForm({ ...PRESETS[name] });
      setEditId(null);
    }
  }

  function startEdit(f: BankFormat) {
    setEditId(f.id);
    setForm({
      bank_name: f.bank_name, default_currency: f.default_currency, header_keyword: f.header_keyword ?? "",
      col_date: f.col_date ?? "", col_in: f.col_in ?? "", col_out: f.col_out ?? "", col_amount: f.col_amount ?? "",
      col_direction: f.col_direction ?? "", col_counterparty: f.col_counterparty ?? "", col_memo: f.col_memo ?? "",
      col_currency: f.col_currency ?? "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function save() {
    if (!form.bank_name.trim()) return alert("은행명을 입력하세요.");
    if (!form.col_date?.trim()) return alert("일자 열 이름을 입력하세요.");
    if (!form.col_in?.trim() && !form.col_out?.trim() && !form.col_amount?.trim())
      return alert("입금/출금 열 또는 금액 열 중 하나는 입력하세요.");
    try {
      if (editId != null) {
        await update.mutateAsync({ id: editId, patch: form });
      } else {
        await create.mutateAsync(form);
      }
      setForm(EMPTY);
      setEditId(null);
    } catch (e) {
      alert(errDetail(e));
    }
  }

  async function onDelete(f: BankFormat) {
    if (!confirm(`'${f.bank_name}' 양식을 삭제하시겠습니까?`)) return;
    try {
      await del.mutateAsync(f.id);
    } catch (e) {
      alert(errDetail(e));
    }
  }

  return (
    <div className="space-y-6">
      <p className="text-[13px] text-slate-500">
        은행별 엑셀 컬럼명을 등록하면, 자금일보 <b>엑셀 가져오기</b>에서 은행을 선택해 정확히 불러옵니다.
        각 칸에는 엑셀 헤더에 들어있는 <b>일부 텍스트</b>만 적으면 됩니다(예: "입금액(원)" → <code>입금액</code>).
      </p>

      {/* 등록/수정 폼 */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex items-center gap-3">
          <h3 className="text-[14px] font-semibold text-slate-800">{editId != null ? "은행 양식 수정" : "은행 양식 등록"}</h3>
          <select onChange={(e) => loadPreset(e.target.value)} value="" className="ml-auto rounded-md border border-slate-300 px-2 py-1.5 text-[12px]">
            <option value="">프리셋 불러오기…</option>
            {Object.keys(PRESETS).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="은행명 *"><input value={form.bank_name} onChange={(e) => set("bank_name", e.target.value)} className="inp" placeholder="예: 국민은행" /></Field>
          <Field label="기본 통화">
            <select value={form.default_currency} onChange={(e) => set("default_currency", e.target.value as Currency)} className="inp">
              <option value="KRW">KRW</option><option value="USD">USD</option><option value="USDT">USDT</option>
            </select>
          </Field>
          <Field label="헤더 식별 키워드"><input value={form.header_keyword ?? ""} onChange={(e) => set("header_keyword", e.target.value)} className="inp" placeholder="예: 거래일시" /></Field>
          <Field label="일자 열 *"><input value={form.col_date ?? ""} onChange={(e) => set("col_date", e.target.value)} className="inp" placeholder="거래일시" /></Field>
          <Field label="입금 열"><input value={form.col_in ?? ""} onChange={(e) => set("col_in", e.target.value)} className="inp" placeholder="입금액" /></Field>
          <Field label="출금 열"><input value={form.col_out ?? ""} onChange={(e) => set("col_out", e.target.value)} className="inp" placeholder="출금액" /></Field>
          <Field label="금액 열(단일)"><input value={form.col_amount ?? ""} onChange={(e) => set("col_amount", e.target.value)} className="inp" placeholder="거래금액 / 거래외화금액" /></Field>
          <Field label="구분 열(입/출)"><input value={form.col_direction ?? ""} onChange={(e) => set("col_direction", e.target.value)} className="inp" placeholder="거래구분" /></Field>
          <Field label="거래처 열"><input value={form.col_counterparty ?? ""} onChange={(e) => set("col_counterparty", e.target.value)} className="inp" placeholder="적요 / 보낸분" /></Field>
          <Field label="메모 열"><input value={form.col_memo ?? ""} onChange={(e) => set("col_memo", e.target.value)} className="inp" placeholder="메모" /></Field>
          <Field label="통화 열"><input value={form.col_currency ?? ""} onChange={(e) => set("col_currency", e.target.value)} className="inp" placeholder="통화 (외환 파일)" /></Field>
        </div>
        <p className="mt-2 text-[11px] text-slate-400">
          ※ 입금/출금이 분리된 양식은 입금·출금 열을, 금액 한 열 + 입출구분인 양식은 금액 열 + 구분 열을 채우세요. 통화 열이 있으면 통화별로 자동 분류됩니다.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          {editId != null && (
            <button onClick={() => { setForm(EMPTY); setEditId(null); }} className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50">취소</button>
          )}
          <button onClick={save} disabled={create.isPending || update.isPending} className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700 disabled:opacity-50">
            {editId != null ? "수정 저장" : "등록"}
          </button>
        </div>
      </div>

      {/* 목록 */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-2.5 text-[13px] font-medium text-slate-700">등록된 은행 양식 ({formats.length})</div>
        <table className="min-w-full text-left text-[12px]">
          <thead>
            <tr className="border-b border-slate-100 text-[11px] uppercase text-slate-400">
              <th className="px-4 py-2 font-medium">은행명</th>
              <th className="px-4 py-2 font-medium">통화</th>
              <th className="px-4 py-2 font-medium">일자</th>
              <th className="px-4 py-2 font-medium">입금/출금 또는 금액+구분</th>
              <th className="px-4 py-2 font-medium">거래처</th>
              <th className="px-4 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {formats.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">등록된 양식이 없습니다. 위에서 프리셋을 불러와 등록하세요.</td></tr>
            ) : (
              formats.map((f) => (
                <tr key={f.id} className="border-b border-slate-50">
                  <td className="px-4 py-2 font-medium text-slate-700">{f.bank_name}</td>
                  <td className="px-4 py-2 text-slate-600">{f.default_currency}</td>
                  <td className="px-4 py-2 text-slate-600">{f.col_date ?? "—"}</td>
                  <td className="px-4 py-2 text-slate-600">
                    {f.col_in || f.col_out ? `${f.col_in ?? "—"} / ${f.col_out ?? "—"}` : `${f.col_amount ?? "—"} + ${f.col_direction ?? "—"}`}
                  </td>
                  <td className="px-4 py-2 text-slate-600">{f.col_counterparty ?? "—"}</td>
                  <td className="px-4 py-2 text-right">
                    <button onClick={() => startEdit(f)} className="mr-2 text-[11px] text-indigo-500 hover:text-indigo-700">수정</button>
                    <button onClick={() => onDelete(f)} className="text-[11px] text-slate-400 hover:text-rose-600">삭제</button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <style jsx>{`
        :global(.inp) {
          margin-top: 4px;
          width: 100%;
          border-radius: 6px;
          border: 1px solid rgb(203 213 225);
          padding: 6px 8px;
          font-size: 13px;
        }
      `}</style>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-[12px] text-slate-500">{label}</label>
      {children}
    </div>
  );
}
