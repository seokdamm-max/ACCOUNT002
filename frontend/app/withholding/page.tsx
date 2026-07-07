"use client";

import { useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import {
  useWithholdingFiling,
  type WithholdingFilingSheet,
  type WithholdingItem,
} from "@/lib/hooks/usePayroll";
import { formatKRW } from "@/lib/format";
import GuideBox from "@/components/common/GuideBox";

const won = (v: string | number) => formatKRW(Number(v));
const now = new Date();

export default function WithholdingPage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1); // 당월
  const { data, isLoading } = useWithholdingFiling(selectedDbId, year, month);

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
        storageKey="withholding"
        tone="sky"
        title="원천세 신고자료 안내 (자동 집계)"
        steps={[
          "이 화면은 별도 업로드가 없습니다. '급여 관리'의 급여 계산과 사업소득(3.3%) 지급 입력으로 금액이 자동 집계됩니다.",
          "연/월을 선택해 근로소득세·사업소득 원천징수 합계를 확인하고 신고하세요.",
        ]}
        note={<>근로소득세 + 지방소득세(소득세의 10%) + 사업소득 원천징수를 합산합니다. <b>신고·납부 기한: 지급 다음 달 10일</b>.</>}
      />
      {/* 기간 선택 */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
        >
          {[now.getFullYear() + 1, now.getFullYear(), now.getFullYear() - 1].map((y) => (
            <option key={y} value={y}>{y}년</option>
          ))}
        </select>
        <select
          value={month}
          onChange={(e) => setMonth(Number(e.target.value))}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
        >
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <option key={m} value={m}>{m}월분</option>
          ))}
        </select>
        {data && (
          <span className="text-[12px] text-slate-500">
            신고·납부 기한: <b className="text-slate-700">{data.due_date}</b> (다음 달 10일)
          </span>
        )}
        <div className="ml-auto">
          <button
            onClick={() => printSheet(data)}
            disabled={!data}
            className="rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-[12px] text-indigo-700 hover:bg-indigo-100 disabled:opacity-40"
          >
            인쇄 / PDF 저장
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 text-[13px]">
        <span className="font-semibold text-slate-700">{companyName}</span>
        <span className="text-slate-400">원천징수이행상황신고서</span>
      </div>

      {isLoading && <p className="text-[13px] text-slate-400">집계 중…</p>}

      {data && (
        <>
          {/* 요약 카드 */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <SummaryCard
              title="근로소득"
              count={data.earned_count}
              gross={data.earned_gross}
              incomeTax={data.earned_income_tax}
              localTax={data.earned_local_tax}
              accent="emerald"
            />
            <SummaryCard
              title="사업소득 (3.3%)"
              count={data.business_count}
              gross={data.business_gross}
              incomeTax={data.business_income_tax}
              localTax={data.business_local_tax}
              accent="sky"
            />
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4">
              <p className="text-[13px] font-semibold text-indigo-700">총 원천징수세액</p>
              <p className="mt-2 text-[24px] font-bold tabular-nums text-indigo-700">
                {won(data.grand_total)} 원
              </p>
              <p className="mt-1 text-[12px] text-indigo-500">
                소득세 {won(data.total_income_tax)} + 지방소득세 {won(data.total_local_tax)}
              </p>
            </div>
          </div>

          {/* 지급명세 표 */}
          <ItemTable title="근로소득 지급명세" items={data.earned_items} codeLabel="사번" />
          <ItemTable title="사업소득 지급명세" items={data.business_items} codeLabel="프로젝트" />
        </>
      )}
    </div>
  );
}

function SummaryCard({
  title,
  count,
  gross,
  incomeTax,
  localTax,
  accent,
}: {
  title: string;
  count: number;
  gross: string;
  incomeTax: string;
  localTax: string;
  accent: "emerald" | "sky";
}) {
  const bar = accent === "emerald" ? "bg-emerald-500" : "bg-sky-500";
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center gap-2">
        <span className={`h-3 w-1.5 rounded ${bar}`} />
        <h3 className="text-[13px] font-semibold text-slate-700">{title}</h3>
        <span className="ml-auto text-[12px] text-slate-400">{count}명</span>
      </div>
      <table className="w-full text-[13px]">
        <tbody>
          <tr className="border-t border-slate-100">
            <td className="py-1 text-slate-500">총지급액</td>
            <td className="py-1 text-right tabular-nums text-slate-700">{won(gross)}</td>
          </tr>
          <tr className="border-t border-slate-100">
            <td className="py-1 text-slate-500">소득세</td>
            <td className="py-1 text-right tabular-nums text-slate-700">{won(incomeTax)}</td>
          </tr>
          <tr className="border-t border-slate-100">
            <td className="py-1 text-slate-500">지방소득세</td>
            <td className="py-1 text-right tabular-nums text-slate-700">{won(localTax)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function ItemTable({
  title,
  items,
  codeLabel,
}: {
  title: string;
  items: WithholdingItem[];
  codeLabel: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-4 py-2.5 text-[13px] font-medium text-slate-700">
        {title} ({items.length}건)
      </div>
      <table className="w-full text-left text-[12px]">
        <thead>
          <tr className="border-b border-slate-100 text-[11px] uppercase text-slate-400">
            <th className="px-4 py-2 font-medium">성명</th>
            <th className="px-4 py-2 font-medium">{codeLabel}</th>
            <th className="px-4 py-2 text-right font-medium">총지급액</th>
            <th className="px-4 py-2 text-right font-medium">소득세</th>
            <th className="px-4 py-2 text-right font-medium">지방소득세</th>
            <th className="px-4 py-2 text-right font-medium">원천징수계</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                내역 없음 (해당 월 급여/지급을 먼저 처리하세요)
              </td>
            </tr>
          ) : (
            items.map((it, i) => (
              <tr key={`${it.person_id}-${i}`} className="border-b border-slate-50">
                <td className="px-4 py-2 text-slate-700">{it.name}</td>
                <td className="px-4 py-2 text-slate-500">{it.code ?? "—"}</td>
                <td className="px-4 py-2 text-right tabular-nums text-slate-700">{won(it.gross)}</td>
                <td className="px-4 py-2 text-right tabular-nums text-slate-700">{won(it.income_tax)}</td>
                <td className="px-4 py-2 text-right tabular-nums text-slate-700">{won(it.local_income_tax)}</td>
                <td className="px-4 py-2 text-right font-medium tabular-nums text-slate-800">{won(it.total)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

function printSheet(data: WithholdingFilingSheet | null | undefined) {
  if (!data) return;
  const rows = (items: WithholdingItem[], codeLabel: string) =>
    `<table><thead><tr><th>성명</th><th>${codeLabel}</th><th class="r">총지급액</th><th class="r">소득세</th><th class="r">지방소득세</th><th class="r">원천징수계</th></tr></thead><tbody>${
      items.length
        ? items
            .map(
              (it) =>
                `<tr><td>${it.name}</td><td>${it.code ?? ""}</td><td class="r">${won(it.gross)}</td><td class="r">${won(it.income_tax)}</td><td class="r">${won(it.local_income_tax)}</td><td class="r">${won(it.total)}</td></tr>`
            )
            .join("")
        : '<tr><td colspan="6" style="text-align:center;color:#94a3b8">내역 없음</td></tr>'
    }</tbody></table>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>원천세 신고</title>
<style>body{font-family:'Malgun Gothic',sans-serif;padding:24px;color:#1e293b}h2{margin:0 0 4px}p{margin:0 0 14px;color:#64748b;font-size:12px}
h3{font-size:13px;margin:18px 0 6px}table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:8px}
th,td{border:1px solid #cbd5e1;padding:5px 8px}th{background:#f1f5f9;text-align:left}.r{text-align:right}
.sum{font-size:13px;margin-top:8px}.sum b{color:#4338ca}</style></head><body>
<h2>${data.company_name} 원천징수이행상황신고서</h2>
<p>사업자번호: ${data.biz_reg_no ?? "—"} &nbsp;|&nbsp; 귀속: ${data.year}년 ${data.month}월분 &nbsp;|&nbsp; 신고·납부기한: ${data.due_date}</p>
<h3>근로소득 (${data.earned_count}명) — 총지급 ${won(data.earned_gross)} / 소득세 ${won(data.earned_income_tax)} / 지방세 ${won(data.earned_local_tax)}</h3>
${rows(data.earned_items, "사번")}
<h3>사업소득 3.3% (${data.business_count}건) — 총지급 ${won(data.business_gross)} / 소득세 ${won(data.business_income_tax)} / 지방세 ${won(data.business_local_tax)}</h3>
${rows(data.business_items, "프로젝트")}
<p class="sum">총 원천징수세액: <b>${won(data.grand_total)} 원</b> (소득세 ${won(data.total_income_tax)} + 지방소득세 ${won(data.total_local_tax)})</p>
</body></html>`;
  const w = window.open("", "_blank", "width=960,height=720");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
}
