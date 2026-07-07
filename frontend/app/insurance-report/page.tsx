"use client";

import { useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import {
  useInsuranceReport,
  type InsuranceReport,
  type InsuranceReportLine,
} from "@/lib/hooks/useEmployees";
import { formatKRW } from "@/lib/format";
import GuideBox from "@/components/common/GuideBox";

const won = (v: string | number) => formatKRW(Number(v));
const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
};

const INS = (l: InsuranceReportLine) =>
  [
    l.national_pension && "국민연금",
    l.health_insurance && "건강보험",
    l.employment_ins && "고용보험",
    l.accident_ins && "산재보험",
  ]
    .filter(Boolean)
    .join(", ") || "—";

export default function InsuranceReportPage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const [start, setStart] = useState(monthStart());
  const [end, setEnd] = useState(today());
  const { data, isLoading } = useInsuranceReport(selectedDbId, start, end);

  if (selectedDbId == null) {
    return (
      <div className="flex h-64 items-center justify-center text-[14px] text-slate-400">
        상단에서 업체를 선택하세요.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <GuideBox
        storageKey="insurance-report"
        tone="sky"
        title="4대보험 신고자료 안내 (자동 산출)"
        steps={[
          "이 화면은 별도 업로드가 없습니다. '직원 관리'에서 입사·퇴사일을 등록하면 취득·상실 대상이 자동 산출됩니다.",
          "기간을 선택해 취득(입사)·상실(퇴사) 목록을 확인하고 공단에 신고하세요.",
        ]}
        note={<>신고기한은 <b>취득·상실 사유 발생일로부터 14일 이내</b>입니다. 보수월액은 직원 급여 정보로 계산됩니다.</>}
      />
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-[12px] text-slate-500">
          기간
          <input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className="ml-1 rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
          />
        </label>
        <span className="text-slate-400">~</span>
        <input
          type="date"
          value={end}
          onChange={(e) => setEnd(e.target.value)}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
        />
        <div className="ml-auto">
          <button
            onClick={() => printReport(data)}
            disabled={!data}
            className="rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-[12px] text-indigo-700 hover:bg-indigo-100 disabled:opacity-40"
          >
            인쇄 / PDF 저장
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 text-[13px]">
        <span className="font-semibold text-slate-700">{companyName}</span>
        <span className="text-slate-400">4대보험 취득·상실 신고</span>
        <span className="text-[11px] text-slate-400">(신고기한: 취득·상실 사유 발생일로부터 14일 이내)</span>
      </div>

      {isLoading && <p className="text-[13px] text-slate-400">조회 중…</p>}

      {data && (
        <>
          <Section
            title="자격 취득 (입사)"
            accent="emerald"
            lines={data.acquisitions}
            dateLabel="취득일"
            emptyMsg="해당 기간 입사자가 없습니다."
          />
          <Section
            title="자격 상실 (퇴사)"
            accent="rose"
            lines={data.losses}
            dateLabel="상실일"
            emptyMsg="해당 기간 퇴사자가 없습니다."
          />
        </>
      )}
    </div>
  );
}

function Section({
  title,
  accent,
  lines,
  dateLabel,
  emptyMsg,
}: {
  title: string;
  accent: "emerald" | "rose";
  lines: InsuranceReportLine[];
  dateLabel: string;
  emptyMsg: string;
}) {
  const bar = accent === "emerald" ? "bg-emerald-500" : "bg-rose-500";
  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2.5">
        <span className={`h-3 w-1.5 rounded ${bar}`} />
        <h3 className="text-[13px] font-semibold text-slate-700">{title}</h3>
        <span className="ml-auto text-[12px] text-slate-400">{lines.length}명</span>
      </div>
      <table className="w-full text-left text-[12px]">
        <thead>
          <tr className="border-b border-slate-100 text-[11px] uppercase text-slate-400">
            <th className="px-4 py-2 font-medium">성명</th>
            <th className="px-4 py-2 font-medium">사번</th>
            <th className="px-4 py-2 font-medium">주민번호</th>
            <th className="px-4 py-2 font-medium">{dateLabel}</th>
            <th className="px-4 py-2 text-right font-medium">보수월액</th>
            <th className="px-4 py-2 font-medium">가입 보험</th>
          </tr>
        </thead>
        <tbody>
          {lines.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                {emptyMsg}
              </td>
            </tr>
          ) : (
            lines.map((l) => (
              <tr key={l.employee_id} className="border-b border-slate-50">
                <td className="px-4 py-2 text-slate-700">{l.name}</td>
                <td className="px-4 py-2 text-slate-500">{l.emp_no}</td>
                <td className="px-4 py-2 text-slate-500">{l.resident_reg_no ?? "미등록"}</td>
                <td className="px-4 py-2 text-slate-700">{l.report_date}</td>
                <td className="px-4 py-2 text-right tabular-nums text-slate-700">{won(l.monthly_salary)}</td>
                <td className="px-4 py-2 text-slate-600">{INS(l)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

function printReport(data: InsuranceReport | null | undefined) {
  if (!data) return;
  const rows = (lines: InsuranceReportLine[], dateLabel: string) =>
    `<table><thead><tr><th>성명</th><th>사번</th><th>주민번호</th><th>${dateLabel}</th><th class="r">보수월액</th><th>가입 보험</th></tr></thead><tbody>${
      lines.length
        ? lines
            .map(
              (l) =>
                `<tr><td>${l.name}</td><td>${l.emp_no}</td><td>${l.resident_reg_no ?? "미등록"}</td><td>${l.report_date}</td><td class="r">${won(l.monthly_salary)}</td><td>${INS(l)}</td></tr>`
            )
            .join("")
        : '<tr><td colspan="6" style="text-align:center;color:#94a3b8">대상 없음</td></tr>'
    }</tbody></table>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>4대보험 취득·상실 신고</title>
<style>body{font-family:'Malgun Gothic',sans-serif;padding:24px;color:#1e293b}h2{margin:0 0 4px}p{margin:0 0 14px;color:#64748b;font-size:12px}
h3{font-size:13px;margin:18px 0 6px}table{width:100%;border-collapse:collapse;font-size:12px}
th,td{border:1px solid #cbd5e1;padding:5px 8px}th{background:#f1f5f9;text-align:left}.r{text-align:right}</style></head><body>
<h2>${data.company_name} 4대보험 취득·상실 신고서</h2>
<p>사업자번호: ${data.biz_reg_no ?? "—"} &nbsp;|&nbsp; 기간: ${data.start_date} ~ ${data.end_date} &nbsp;|&nbsp; 신고기한: 사유발생일 +14일</p>
<h3>자격 취득(입사) — ${data.acquisitions.length}명</h3>
${rows(data.acquisitions, "취득일")}
<h3>자격 상실(퇴사) — ${data.losses.length}명</h3>
${rows(data.losses, "상실일")}
</body></html>`;
  const w = window.open("", "_blank", "width=960,height=720");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
}
