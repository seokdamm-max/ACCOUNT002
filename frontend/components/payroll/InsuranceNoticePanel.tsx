"use client";

import { useRef, useState } from "react";
import {
  useInsuranceNotices,
  useUploadNotice,
  useApplyNotice,
  useUpdateNoticeRows,
  useDeleteNotice,
  downloadNoticeFile,
  INSURANCE_META,
  type InsuranceType,
  type InsuranceNotice,
  type NoticeRow,
} from "@/lib/hooks/usePayrollInsurance";

const won = (v: number) => Math.round(Number(v) || 0).toLocaleString("ko-KR");
const TYPES: InsuranceType[] = ["NP", "HI", "EI", "AI"];

function errDetail(e: unknown): string {
  return (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "처리 실패";
}

interface Props {
  companyId: number | null;
  year: number;
  month: number;
}

export default function InsuranceNoticePanel({ companyId, year, month }: Props) {
  const { data: notices = [] } = useInsuranceNotices(companyId, year, month);
  const byType = new Map(notices.map((n) => [n.insurance_type, n]));

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-1 flex items-center gap-2">
        <h3 className="text-[13px] font-semibold text-slate-700">4대보험 통지서(EDI) 첨부·자동반영</h3>
      </div>
      <p className="mb-3 text-[11px] text-slate-400">
        공단에서 받은 개별 통지서(EDI 엑셀)를 올리면 직원별 보험료를 읽어 급여에 반영합니다. 먼저 &apos;급여 계산&apos;을 한 뒤 반영하세요.
      </p>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {TYPES.map((t) => (
          <NoticeCard
            key={t}
            type={t}
            notice={byType.get(t)}
            companyId={companyId}
            year={year}
            month={month}
          />
        ))}
      </div>
    </div>
  );
}

function NoticeCard({
  type, notice, companyId, year, month,
}: {
  type: InsuranceType;
  notice?: InsuranceNotice;
  companyId: number | null;
  year: number;
  month: number;
}) {
  const meta = INSURANCE_META[type];
  const upload = useUploadNotice();
  const apply = useApplyNotice();
  const update = useUpdateNoticeRows();
  const del = useDeleteNotice();
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<NoticeRow[] | null>(null);
  const [busy, setBusy] = useState(false);

  const editRows = rows ?? notice?.parsed ?? [];

  async function onFile(file: File | undefined) {
    if (!file || companyId == null) return;
    setBusy(true);
    try {
      const n = await upload.mutateAsync({ companyId, year, month, insuranceType: type, file });
      setRows(null);
      setOpen(true);
      if (n.total_count === 0) alert("직원별 보험료 행을 찾지 못했습니다. 통지서(EDI) 원본인지 확인하세요. (성명·보험료 열 필요)");
      else if (n.matched_count < n.total_count) alert(`파싱 ${n.total_count}건 중 ${n.matched_count}건만 직원과 매칭됐습니다. 미리보기에서 확인하세요.`);
    } catch (e) {
      alert(errDetail(e));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function onApply() {
    if (!notice) return;
    if (!confirm(`${meta.label} 보험료를 ${year}년 ${month}월 급여에 반영할까요?`)) return;
    setBusy(true);
    try {
      const r = await apply.mutateAsync(notice.id);
      alert(`${r.label} 반영 완료 · 적용 ${r.applied}명 / 건너뜀 ${r.skipped}명` + (r.missing.length ? `\n미반영: ${r.missing.join(", ")}` : ""));
    } catch (e) {
      alert(errDetail(e));
    } finally {
      setBusy(false);
    }
  }

  async function saveRows() {
    if (!notice) return;
    setBusy(true);
    try {
      await update.mutateAsync({ id: notice.id, rows: editRows });
      setRows(null);
      alert("미리보기 수정 저장됨. 다시 '반영'을 눌러 급여에 적용하세요.");
    } catch (e) {
      alert(errDetail(e));
    } finally {
      setBusy(false);
    }
  }

  function setCell(i: number, key: keyof NoticeRow, v: string) {
    const base = [...editRows];
    base[i] = { ...base[i], [key]: Number(v.replace(/[^0-9]/g, "")) || 0 };
    setRows(base);
  }

  return (
    <div className="rounded-md border border-slate-200 p-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-medium text-slate-700">{meta.label}</span>
          {notice ? (
            notice.applied ? (
              <span className="rounded-full border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700">반영됨</span>
            ) : (
              <span className="rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-700">반영 대기</span>
            )
          ) : (
            <span className="rounded-full border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-400">미첨부</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => fileRef.current?.click()}
            disabled={busy || companyId == null}
            className="rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            {notice ? "다시 업로드" : "통지서 업로드"}
          </button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
      </div>

      {notice && (
        <>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
            <button onClick={() => downloadNoticeFile(notice)} className="max-w-[160px] truncate text-slate-500 hover:text-indigo-600 hover:underline" title={notice.orig_name}>📎 {notice.orig_name}</button>
            <span>파싱 {notice.total_count}건 · 매칭 {notice.matched_count}건</span>
            <button onClick={() => setOpen((v) => !v)} className="text-indigo-600 hover:underline">{open ? "미리보기 닫기" : "미리보기"}</button>
            <button
              onClick={onApply}
              disabled={busy || notice.matched_count === 0}
              className="ml-auto rounded bg-indigo-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              급여에 반영
            </button>
            <button onClick={() => { if (confirm("통지서를 삭제할까요? (이미 반영된 급여 금액은 유지됩니다)")) del.mutate(notice.id); }} className="text-slate-400 hover:text-rose-600">삭제</button>
          </div>

          {open && (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-slate-500">
                    <th className="px-1 py-1 font-medium">성명</th>
                    {!meta.erOnly && <th className="px-1 py-1 text-right font-medium">근로자부담</th>}
                    <th className="px-1 py-1 text-right font-medium">사업주부담</th>
                    {meta.hasLtc && <th className="px-1 py-1 text-right font-medium">장기요양(근로자)</th>}
                    {meta.hasLtc && <th className="px-1 py-1 text-right font-medium">장기요양(사업주)</th>}
                    <th className="px-1 py-1 font-medium">매칭</th>
                  </tr>
                </thead>
                <tbody>
                  {editRows.map((r, i) => (
                    <tr key={i} className={`border-b border-slate-50 ${r.matched ? "" : "bg-rose-50/40"}`}>
                      <td className="px-1 py-1 text-slate-700">{r.name}</td>
                      {!meta.erOnly && (
                        <td className="px-1 py-1 text-right">
                          <input value={won(r.ee)} onChange={(e) => setCell(i, "ee", e.target.value)} className="w-20 rounded border border-slate-200 px-1 py-0.5 text-right tabular-nums" />
                        </td>
                      )}
                      <td className="px-1 py-1 text-right">
                        <input value={won(r.er)} onChange={(e) => setCell(i, "er", e.target.value)} className="w-20 rounded border border-slate-200 px-1 py-0.5 text-right tabular-nums" />
                      </td>
                      {meta.hasLtc && (
                        <td className="px-1 py-1 text-right">
                          <input value={won(r.ltc_ee)} onChange={(e) => setCell(i, "ltc_ee", e.target.value)} className="w-16 rounded border border-slate-200 px-1 py-0.5 text-right tabular-nums" />
                        </td>
                      )}
                      {meta.hasLtc && (
                        <td className="px-1 py-1 text-right">
                          <input value={won(r.ltc_er)} onChange={(e) => setCell(i, "ltc_er", e.target.value)} className="w-16 rounded border border-slate-200 px-1 py-0.5 text-right tabular-nums" />
                        </td>
                      )}
                      <td className="px-1 py-1">
                        {r.matched ? <span className="text-emerald-600">✓</span> : <span className="text-rose-500">미매칭</span>}
                      </td>
                    </tr>
                  ))}
                  {editRows.length === 0 && (
                    <tr><td colSpan={6} className="py-3 text-center text-slate-400">파싱된 직원 행이 없습니다.</td></tr>
                  )}
                </tbody>
              </table>
              {rows && (
                <div className="mt-1.5 flex justify-end gap-2">
                  <button onClick={() => setRows(null)} className="rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50">되돌리기</button>
                  <button onClick={saveRows} disabled={busy} className="rounded bg-slate-700 px-2 py-1 text-[11px] text-white hover:bg-slate-600 disabled:opacity-50">수정 저장</button>
                </div>
              )}
              <p className="mt-1 text-[10px] text-slate-400">미매칭(빨강)은 직원 이름이 일치하지 않은 행으로, 반영에서 제외됩니다. 금액을 고치면 &apos;수정 저장&apos; 후 다시 반영하세요.</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
