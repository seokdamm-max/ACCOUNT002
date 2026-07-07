"use client";

import { useEffect, useState } from "react";
import { formatKRW } from "@/lib/format";
import { useUpdatePayroll, type PayrollRecord } from "@/lib/hooks/usePayroll";
import type { Employee } from "@/lib/hooks/useEmployees";

const won = (v: string | number) => formatKRW(Number(v));

// 수정 가능한 지급/공제 항목
const PAY_FIELDS: { key: keyof PayrollRecord; label: string }[] = [
  { key: "base_salary", label: "기본급" },
  { key: "meal_allowance", label: "식대" },
  { key: "transport_allowance", label: "교통비" },
  { key: "other_allowance", label: "기타수당" },
  { key: "overtime_pay", label: "초과근무수당" },
  { key: "bonus", label: "상여금" },
];
const DED_FIELDS: { key: keyof PayrollRecord; label: string }[] = [
  { key: "income_tax", label: "소득세" },
  { key: "local_income_tax", label: "지방소득세" },
  { key: "national_pension_ee", label: "국민연금" },
  { key: "health_insurance_ee", label: "건강보험" },
  { key: "ltc_insurance_ee", label: "장기요양" },
  { key: "employment_ins_ee", label: "고용보험" },
];
const EDIT_KEYS = [...PAY_FIELDS, ...DED_FIELDS].map((f) => f.key as string);

type Line = { label: string; value: string };

function withCommas(s: string): string {
  if (!s) return "";
  const [int, ...rest] = s.split(".");
  return (int || "").replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (rest.length ? "." + rest.join("") : "");
}

interface Props {
  record: PayrollRecord | null; // null = 닫힘
  employee?: Employee;
  companyName: string;
  onClose: () => void;
}

export default function PayslipModal({ record, employee, companyName, onClose }: Props) {
  const update = useUpdatePayroll();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});
  const [error, setError] = useState("");

  useEffect(() => {
    if (record) {
      const f: Record<string, string> = {};
      for (const k of EDIT_KEYS) f[k] = String(Math.round(Number(record[k as keyof PayrollRecord])));
      setForm(f);
      setEditing(false);
      setError("");
    }
  }, [record]);

  if (!record) return null;
  const r = record;
  const empName = employee?.name ?? `사번 ${r.employee_id}`;
  const editable = r.status === "DRAFT";

  const num = (k: string) => Number(form[k] || 0);
  const grossLive = PAY_FIELDS.reduce((s, f) => s + num(f.key as string), 0);
  const dedLive = DED_FIELDS.reduce((s, f) => s + num(f.key as string), 0);
  const netLive = grossLive - dedLive;

  const set = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v.replace(/,/g, "").replace(/[^0-9]/g, "") }));

  async function save() {
    setError("");
    try {
      const patch: Record<string, number> = {};
      for (const k of EDIT_KEYS) patch[k] = num(k);
      await update.mutateAsync({ id: r.id, patch });
      setEditing(false);
    } catch (e) {
      setError((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "저장 실패");
    }
  }

  const payView: Line[] = PAY_FIELDS.map((f) => ({ label: f.label, value: String(r[f.key]) })).filter((l) => Number(l.value) > 0);
  const dedView: Line[] = DED_FIELDS.map((f) => ({ label: f.label, value: String(r[f.key]) })).filter((l) => Number(l.value) > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800">
            급여명세서
            {r.is_manual && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">수동수정</span>}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>

        {/* 헤더 정보 */}
        <div className="mb-3 rounded-lg bg-slate-50 px-4 py-3 text-[12px] text-slate-600">
          <div className="flex justify-between">
            <span>회사: <b className="text-slate-800">{companyName}</b></span>
            <span>귀속: {r.pay_year}년 {r.pay_month}월</span>
          </div>
          <div className="mt-1 flex justify-between">
            <span>성명: <b className="text-slate-800">{empName}</b>{employee?.emp_no ? ` (${employee.emp_no})` : ""}</span>
            <span>{[employee?.department, employee?.position].filter(Boolean).join(" / ") || "—"}</span>
          </div>
        </div>

        {editing ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <EditBox title="지급 항목" fields={PAY_FIELDS} form={form} set={set} total={grossLive} totalLabel="지급 합계" accent="emerald" />
              <EditBox title="공제 항목" fields={DED_FIELDS} form={form} set={set} total={dedLive} totalLabel="공제 합계" accent="rose" />
            </div>
            <div className="mt-3 flex items-center justify-between rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3">
              <span className="text-[13px] font-medium text-indigo-700">실수령액</span>
              <span className="text-[20px] font-bold tabular-nums text-indigo-700">{won(netLive)} 원</span>
            </div>
            {error && <p className="mt-2 text-[12px] text-red-600">{error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setEditing(false)} className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50">취소</button>
              <button onClick={save} disabled={update.isPending} className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700 disabled:opacity-50">
                {update.isPending ? "저장 중…" : "저장"}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Box title="지급 항목" lines={payView} totalLabel="지급 합계" total={r.gross_pay} accent="emerald" />
              <Box title="공제 항목" lines={dedView} totalLabel="공제 합계" total={r.total_deduction} accent="rose" />
            </div>
            <div className="mt-3 flex items-center justify-between rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3">
              <span className="text-[13px] font-medium text-indigo-700">실수령액</span>
              <span className="text-[20px] font-bold tabular-nums text-indigo-700">{won(r.net_pay)} 원</span>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              {editable && (
                <button onClick={() => setEditing(true)} className="mr-auto rounded-md border border-amber-300 bg-amber-50 px-4 py-1.5 text-[13px] text-amber-700 hover:bg-amber-100">
                  ✏️ 수정
                </button>
              )}
              <button onClick={onClose} className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50">닫기</button>
              <button onClick={() => printPayslip(companyName, r, employee)} className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700">
                인쇄 / PDF 저장
              </button>
            </div>
            {!editable && <p className="mt-2 text-right text-[11px] text-slate-400">승인·지급된 급여는 수정할 수 없습니다.</p>}
          </>
        )}
      </div>
    </div>
  );
}

function EditBox({
  title, fields, form, set, total, totalLabel, accent,
}: {
  title: string;
  fields: { key: keyof PayrollRecord; label: string }[];
  form: Record<string, string>;
  set: (k: string, v: string) => void;
  total: number;
  totalLabel: string;
  accent: "emerald" | "rose";
}) {
  const bar = accent === "emerald" ? "bg-emerald-500" : "bg-rose-500";
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <div className="mb-2 flex items-center gap-1.5">
        <span className={`h-3 w-1.5 rounded ${bar}`} />
        <h3 className="text-[13px] font-semibold text-slate-700">{title}</h3>
      </div>
      <table className="w-full text-[12px]">
        <tbody>
          {fields.map((f) => (
            <tr key={f.key as string} className="border-t border-slate-50">
              <td className="py-1 text-slate-500">{f.label}</td>
              <td className="py-1">
                <input
                  inputMode="numeric"
                  value={withCommas(form[f.key as string] ?? "")}
                  onChange={(e) => set(f.key as string, e.target.value)}
                  className="w-full rounded border border-slate-300 px-1.5 py-0.5 text-right tabular-nums"
                />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-slate-200">
            <td className="py-1.5 font-medium text-slate-600">{totalLabel}</td>
            <td className="py-1.5 text-right font-semibold tabular-nums text-slate-800">{won(total)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function Box({
  title, lines, totalLabel, total, accent,
}: {
  title: string;
  lines: Line[];
  totalLabel: string;
  total: string;
  accent: "emerald" | "rose";
}) {
  const bar = accent === "emerald" ? "bg-emerald-500" : "bg-rose-500";
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <div className="mb-2 flex items-center gap-1.5">
        <span className={`h-3 w-1.5 rounded ${bar}`} />
        <h3 className="text-[13px] font-semibold text-slate-700">{title}</h3>
      </div>
      <table className="w-full text-[12px]">
        <tbody>
          {lines.length === 0 ? (
            <tr><td className="py-1 text-slate-400">—</td></tr>
          ) : (
            lines.map((l) => (
              <tr key={l.label} className="border-t border-slate-50">
                <td className="py-1 text-slate-500">{l.label}</td>
                <td className="py-1 text-right tabular-nums text-slate-700">{won(l.value)}</td>
              </tr>
            ))
          )}
        </tbody>
        <tfoot>
          <tr className="border-t border-slate-200">
            <td className="py-1.5 font-medium text-slate-600">{totalLabel}</td>
            <td className="py-1.5 text-right font-semibold tabular-nums text-slate-800">{won(total)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function printPayslip(companyName: string, r: PayrollRecord, employee?: Employee) {
  const empName = employee?.name ?? `사번 ${r.employee_id}`;
  const payView = PAY_FIELDS.map((f) => ({ label: f.label, value: String(r[f.key]) })).filter((l) => Number(l.value) > 0);
  const dedView = DED_FIELDS.map((f) => ({ label: f.label, value: String(r[f.key]) })).filter((l) => Number(l.value) > 0);
  const rows = (lines: Line[]) =>
    lines.map((l) => `<tr><td>${l.label}</td><td class="r">${won(l.value)}</td></tr>`).join("");
  const info = [employee?.department, employee?.position].filter(Boolean).join(" / ") || "";
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>급여명세서</title>
<style>body{font-family:'Malgun Gothic',sans-serif;padding:28px;color:#1e293b}
h2{margin:0 0 4px;text-align:center}.meta{margin:8px 0 16px;font-size:12px;color:#475569;display:flex;justify-content:space-between;border-bottom:1px solid #cbd5e1;padding-bottom:8px}
.wrap{display:flex;gap:16px}.col{flex:1}table{width:100%;border-collapse:collapse;font-size:12px}
th,td{border:1px solid #cbd5e1;padding:5px 8px}th{background:#f1f5f9;text-align:left}.r{text-align:right}
tfoot td{background:#f8fafc;font-weight:600}
.net{margin-top:16px;display:flex;justify-content:space-between;align-items:center;border:2px solid #6366f1;border-radius:8px;padding:10px 16px;background:#eef2ff}
.net b{font-size:18px;color:#4338ca}</style></head><body>
<h2>${r.pay_year}년 ${r.pay_month}월 급여명세서</h2>
<div class="meta"><span>${companyName}</span><span>${empName}${employee?.emp_no ? " (" + employee.emp_no + ")" : ""} ${info}</span></div>
<div class="wrap">
<div class="col"><table><thead><tr><th>지급 항목</th><th class="r">금액</th></tr></thead>
<tbody>${rows(payView) || '<tr><td colspan="2">—</td></tr>'}</tbody>
<tfoot><tr><td>지급 합계</td><td class="r">${won(r.gross_pay)}</td></tr></tfoot></table></div>
<div class="col"><table><thead><tr><th>공제 항목</th><th class="r">금액</th></tr></thead>
<tbody>${rows(dedView) || '<tr><td colspan="2">—</td></tr>'}</tbody>
<tfoot><tr><td>공제 합계</td><td class="r">${won(r.total_deduction)}</td></tr></tfoot></table></div>
</div>
<div class="net"><span>실수령액</span><b>${won(r.net_pay)} 원</b></div>
${r.paid_date ? `<p style="font-size:11px;color:#64748b;margin-top:10px">지급일: ${r.paid_date}</p>` : ""}
</body></html>`;
  const w = window.open("", "_blank", "width=820,height=700");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
}
