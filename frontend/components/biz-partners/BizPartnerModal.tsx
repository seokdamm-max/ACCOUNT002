"use client";

import { useState } from "react";
import {
  useBizPartners,
  useCreateBizPartner,
  useUpdateBizPartner,
  useDeleteBizPartner,
  type BizPartner,
} from "@/lib/hooks/useBizPartners";

interface Props {
  companyId: number;
  onClose: () => void;
  /** 지정 시 '선택' 버튼 노출 → 선택한 거래처 반환. */
  onSelect?: (p: BizPartner) => void;
}

const EMPTY = { biz_no: "", name: "", ceo_name: "", biz_item: "", phone: "", email: "", memo: "" };

function errDetail(e: unknown): string {
  return (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "처리 실패";
}

export default function BizPartnerModal({ companyId, onClose, onSelect }: Props) {
  const [q, setQ] = useState("");
  const { data: partners = [] } = useBizPartners(companyId, q);
  const create = useCreateBizPartner();
  const update = useUpdateBizPartner();
  const del = useDeleteBizPartner();

  const [form, setForm] = useState({ ...EMPTY });
  const [editId, setEditId] = useState<number | null>(null);
  const set = (k: keyof typeof form, v: string) => setForm((p) => ({ ...p, [k]: v }));

  function startEdit(p: BizPartner) {
    setEditId(p.id);
    setForm({
      biz_no: p.biz_no ?? "", name: p.name, ceo_name: p.ceo_name ?? "",
      biz_item: p.biz_item ?? "", phone: p.phone ?? "", email: p.email ?? "", memo: p.memo ?? "",
    });
  }
  function resetForm() {
    setForm({ ...EMPTY });
    setEditId(null);
  }

  async function save() {
    if (!form.name.trim()) return alert("상호(거래처명)를 입력하세요.");
    const payload = {
      biz_no: form.biz_no.trim() || null,
      name: form.name.trim(),
      ceo_name: form.ceo_name.trim() || null,
      biz_item: form.biz_item.trim() || null,
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      memo: form.memo.trim() || null,
    };
    try {
      if (editId != null) {
        await update.mutateAsync({ id: editId, patch: payload });
      } else {
        await create.mutateAsync({ company_id: companyId, ...payload });
      }
      resetForm();
    } catch (e) {
      alert(errDetail(e));
    }
  }

  async function remove(p: BizPartner) {
    if (!confirm(`'${p.name}' 거래처를 삭제하시겠습니까?`)) return;
    try {
      await del.mutateAsync(p.id);
      if (editId === p.id) resetForm();
    } catch (e) {
      alert(errDetail(e));
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">{onSelect ? "거래처 선택" : "거래처 관리"}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>

        {/* 등록/수정 폼 */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="mb-2 text-[12px] font-medium text-slate-600">{editId != null ? "거래처 수정" : "거래처 등록"}</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Field label="상호 *"><input value={form.name} onChange={(e) => set("name", e.target.value)} className="inp" placeholder="거래처명" /></Field>
            <Field label="사업자번호"><input value={form.biz_no} onChange={(e) => set("biz_no", e.target.value.replace(/[^0-9]/g, "").slice(0, 10))} className="inp" placeholder="숫자 10자리" /></Field>
            <Field label="대표자"><input value={form.ceo_name} onChange={(e) => set("ceo_name", e.target.value)} className="inp" /></Field>
            <Field label="업태/종목"><input value={form.biz_item} onChange={(e) => set("biz_item", e.target.value)} className="inp" /></Field>
            <Field label="연락처"><input value={form.phone} onChange={(e) => set("phone", e.target.value)} className="inp" /></Field>
            <Field label="이메일"><input value={form.email} onChange={(e) => set("email", e.target.value)} className="inp" /></Field>
          </div>
          <div className="mt-2 flex justify-end gap-2">
            {editId != null && <button onClick={resetForm} className="rounded-md border border-slate-300 px-3 py-1 text-[12px] text-slate-600 hover:bg-white">취소</button>}
            <button onClick={save} disabled={create.isPending || update.isPending} className="rounded-md bg-indigo-600 px-3 py-1 text-[12px] text-white hover:bg-indigo-700 disabled:opacity-50">
              {editId != null ? "수정 저장" : "등록"}
            </button>
          </div>
        </div>

        {/* 검색 */}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 상호·사업자번호 검색" className="mt-3 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />

        {/* 목록 */}
        <div className="mt-2 max-h-72 overflow-y-auto rounded-lg border border-slate-200">
          <table className="min-w-full text-left text-[12px]">
            <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase text-slate-400">
              <tr>
                <th className="px-3 py-2 font-medium">상호</th>
                <th className="px-3 py-2 font-medium">사업자번호</th>
                <th className="px-3 py-2 font-medium">대표자</th>
                <th className="px-3 py-2 text-right font-medium">관리</th>
              </tr>
            </thead>
            <tbody>
              {partners.length === 0 ? (
                <tr><td colSpan={4} className="px-3 py-8 text-center text-slate-400">{q ? "검색 결과가 없습니다." : "등록된 거래처가 없습니다."}</td></tr>
              ) : (
                partners.map((p) => (
                  <tr key={p.id} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="px-3 py-2 text-slate-700">{p.name}{p.company_id === null && <span className="ml-1 text-[10px] text-slate-400">(공통)</span>}</td>
                    <td className="px-3 py-2 text-slate-500">{p.biz_no ?? "—"}</td>
                    <td className="px-3 py-2 text-slate-500">{p.ceo_name ?? "—"}</td>
                    <td className="px-3 py-2 text-right">
                      {onSelect && (
                        <button onClick={() => { onSelect(p); onClose(); }} className="mr-2 rounded bg-indigo-50 px-2 py-0.5 text-[11px] text-indigo-700 hover:bg-indigo-100">선택</button>
                      )}
                      <button onClick={() => startEdit(p)} className="mr-2 text-[11px] text-slate-500 hover:text-indigo-600">수정</button>
                      <button onClick={() => remove(p)} className="text-[11px] text-slate-400 hover:text-rose-600">삭제</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex justify-end">
          <button onClick={onClose} className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50">닫기</button>
        </div>
      </div>
      <style jsx>{`
        :global(.inp) {
          margin-top: 3px;
          width: 100%;
          border-radius: 6px;
          border: 1px solid rgb(203 213 225);
          padding: 5px 7px;
          font-size: 12px;
        }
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
