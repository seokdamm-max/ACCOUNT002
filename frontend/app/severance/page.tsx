"use client";

import { useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import { useSeverance, type SeveranceReport, type SeveranceLine } from "@/lib/hooks/useEmployees";
import { formatKRW } from "@/lib/format";

const won = (v: string | number) => formatKRW(Number(v));
const today = () => new Date().toISOString().slice(0, 10);

const SOURCE_LABEL: Record<string, string> = {
  PAYROLL_3M: "최근 3개월 급여",
  EMPLOYEE_BASE: "기본급+수당",
};

export default function SeverancePage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const [asOf, setAsOf] = useState(today());
  const { data, isLoading } = useSeverance(selectedDbId, asOf);

  if (selectedDbId == null) {
    return (
      <div className="flex h-64 items-center justify-center text-[14px] text-slate-400">
        상단에서 업체를 선택하세요.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-[12px] text-slate-500">
          기준일
          <input
            type="date"
            value={asOf}
            onChange={(e) => setAsOf(e.target.value)}
            className="ml-1 rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
          />
        </label>
        <span className="text-[13px] font-semibold text-slate-700">{companyName}</span>
        <span className="text-[12px] text-slate-400">퇴직급여 추계 (충당)</span>
        <div className="ml-auto">
          <button
            onClick={() => printReport(data)}
            disabled={!data}
            className="rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-[12px] text-indigo-700 hover:bg-indigo-100 disabled:opacity-40"
          >
            인쇄
          </button>
        </div>
      </div>

      {data && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4">
          <p className="text-[13px] font-semibold text-indigo-700">퇴직급여 추계 합계</p>
          <p className="mt-1 text-[24px] font-bold tabular-nums text-indigo-700">{won(data.total_estimate)} 원</p>
          <p className="mt-1 text-[12px] text-indigo-500">재직 직원 {data.lines.length}명 · 기준일 {data.as_of}</p>
        </div>
      )}

      {isLoading && <p className="text-[13px] text-slate-400">추계 중…</p>}

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <table className="min-w-full text-left text-[12px]">
          <thead>
            <tr className="border-b border-slate-100 text-[11px] uppercase text-slate-400">
              <th className="px-3 py-2 font-medium">성명</th>
              <th className="px-3 py-2 font-medium">입사일</th>
              <th className="px-3 py-2 text-right font-medium">근속</th>
              <th className="px-3 py-2 text-right font-medium">평균월임금</th>
              <th className="px-3 py-2 font-medium">임금기준</th>
              <th className="px-3 py-2 text-right font-medium">퇴직급여 추계</th>
            </tr>
          </thead>
          <tbody>
            {!data || data.lines.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                  재직 직원이 없습니다.
                </td>
              </tr>
            ) : (
              data.lines.map((l) => <Row key={l.employee_id} l={l} />)
            )}
          </tbody>
        </table>
      </div>

      <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-[11px] leading-relaxed text-slate-500">
        ※ 추계 = 평균월임금 × (재직일수 ÷ 365). 평균임금은 최근 3개월 급여 평균(없으면 기본급+수당)입니다.
        법정 퇴직금은 1년 이상 근속자가 대상이며, 본 금액은 충당·참고용 추정입니다(실제 평균임금·상여 반영 시 달라질 수 있음).
      </p>
    </div>
  );
}

function Row({ l }: { l: SeveranceLine }) {
  return (
    <tr className="border-b border-slate-50">
      <td className="px-3 py-2 text-slate-700">
        {l.name} <span className="text-slate-400">{l.emp_no}</span>
        {!l.eligible && <span className="ml-1 rounded bg-amber-50 px-1 text-[10px] text-amber-600">1년 미만</span>}
      </td>
      <td className="px-3 py-2 text-slate-600">{l.join_date}</td>
      <td className="px-3 py-2 text-right tabular-nums text-slate-600">{l.tenure_years}년</td>
      <td className="px-3 py-2 text-right tabular-nums text-slate-700">{won(l.avg_monthly_wage)}</td>
      <td className="px-3 py-2 text-[11px] text-slate-400">{SOURCE_LABEL[l.wage_source] ?? l.wage_source}</td>
      <td className="px-3 py-2 text-right font-medium tabular-nums text-slate-800">{won(l.severance_estimate)}</td>
    </tr>
  );
}

function printReport(data: SeveranceReport | null | undefined) {
  if (!data) return;
  const rows = data.lines
    .map(
      (l) =>
        `<tr><td>${l.name} (${l.emp_no})</td><td>${l.join_date}</td><td style="text-align:right">${l.tenure_years}년</td><td class="r">${won(l.avg_monthly_wage)}</td><td class="r">${won(l.severance_estimate)}</td></tr>`
    )
    .join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>퇴직급여 추계</title>
<style>body{font-family:'Malgun Gothic',sans-serif;padding:24px;color:#1e293b}h2{margin:0 0 4px}p{margin:0 0 14px;color:#64748b;font-size:12px}
table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #cbd5e1;padding:5px 8px}th{background:#f1f5f9;text-align:left}.r{text-align:right}
tfoot td{background:#f8fafc;font-weight:600}</style></head><body>
<h2>${data.company_name} 퇴직급여 추계명세서</h2>
<p>기준일: ${data.as_of} · 재직 ${data.lines.length}명 · 추계 합계 ${won(data.total_estimate)}원</p>
<table><thead><tr><th>성명</th><th>입사일</th><th style="text-align:right">근속</th><th class="r">평균월임금</th><th class="r">퇴직급여 추계</th></tr></thead>
<tbody>${rows || '<tr><td colspan="5" style="text-align:center;color:#94a3b8">대상 없음</td></tr>'}</tbody>
<tfoot><tr><td colspan="4">합계</td><td class="r">${won(data.total_estimate)}</td></tr></tfoot>
</table>
<p style="margin-top:10px;font-size:11px">※ 평균월임금 × (재직일수÷365) 기준 추정. 1년 이상 근속자가 법정 대상.</p>
</body></html>`;
  const w = window.open("", "_blank", "width=920,height=720");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
}
