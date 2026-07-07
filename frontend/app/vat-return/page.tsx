"use client";

import { useMemo, useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import { useVatSummary, type VatSummary } from "@/lib/hooks/useVat";

const won = (v: string | number) =>
  Number(v).toLocaleString("ko-KR", { maximumFractionDigits: 0 });

const VAT_TYPE_LABEL: Record<string, string> = {
  GENERAL: "일반과세",
  SIMPLIFIED: "간이과세",
  EXEMPT: "면세사업자",
};

type Preset = {
  key: string;
  label: string;
  range: (y: number) => [string, string];
};

const d = (y: number, m: number, day: number) =>
  `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

const PRESETS: Preset[] = [
  { key: "1H", label: "상반기 (1~6월)", range: (y) => [d(y, 1, 1), d(y, 6, 30)] },
  { key: "2H", label: "하반기 (7~12월)", range: (y) => [d(y, 7, 1), d(y, 12, 31)] },
  { key: "1Q", label: "1기 예정 (1~3월)", range: (y) => [d(y, 1, 1), d(y, 3, 31)] },
  { key: "2Q", label: "1기 확정 (4~6월)", range: (y) => [d(y, 4, 1), d(y, 6, 30)] },
  { key: "3Q", label: "2기 예정 (7~9월)", range: (y) => [d(y, 7, 1), d(y, 9, 30)] },
  { key: "4Q", label: "2기 확정 (10~12월)", range: (y) => [d(y, 10, 1), d(y, 12, 31)] },
  { key: "Y", label: "연간 (1~12월)", range: (y) => [d(y, 1, 1), d(y, 12, 31)] },
];

const thisYear = new Date().getFullYear();

export default function VatReturnPage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const [year, setYear] = useState(thisYear);
  const [presetKey, setPresetKey] = useState("2Q");
  const [vaRate, setVaRate] = useState(15); // 간이 부가가치율(%)

  const preset = PRESETS.find((p) => p.key === presetKey) ?? PRESETS[0];
  const [start, end] = useMemo(() => preset.range(year), [preset, year]);

  const { data, isLoading } = useVatSummary(selectedDbId, start, end, vaRate / 100);

  if (selectedDbId == null) {
    return (
      <div className="flex h-64 items-center justify-center text-[14px] text-slate-400">
        상단에서 업체를 선택하세요.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 기간 선택 */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
        >
          {[thisYear + 1, thisYear, thisYear - 1, thisYear - 2].map((y) => (
            <option key={y} value={y}>
              {y}년
            </option>
          ))}
        </select>
        <select
          value={presetKey}
          onChange={(e) => setPresetKey(e.target.value)}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
        >
          {PRESETS.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
        <span className="text-[12px] text-slate-500">
          {start} ~ {end}
        </span>
        {data?.vat_type === "SIMPLIFIED" && (
          <label className="flex items-center gap-1 text-[12px] text-slate-500">
            부가가치율
            <input
              type="number"
              value={vaRate}
              min={5}
              max={40}
              onChange={(e) => setVaRate(Number(e.target.value))}
              className="w-16 rounded-md border border-slate-300 px-2 py-1 text-right text-[13px]"
            />
            %
          </label>
        )}
        <div className="ml-auto">
          <button
            onClick={() => printReport(companyName, data, start, end)}
            disabled={!data}
            className="rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-[12px] text-indigo-700 hover:bg-indigo-100 disabled:opacity-40"
          >
            인쇄
          </button>
        </div>
      </div>

      {/* 안내 배너 */}
      <div className="flex items-center gap-2 text-[13px]">
        <span className="font-semibold text-slate-700">{companyName}</span>
        {data && (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
            {VAT_TYPE_LABEL[data.vat_type] ?? data.vat_type}
          </span>
        )}
      </div>

      {isLoading && <p className="text-[13px] text-slate-400">집계 중…</p>}

      {data && data.vat_type === "EXEMPT" && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-700">
          면세사업자는 부가가치세 신고 대상이 아닙니다. (면세 매출/매입 내역만 참고로 표시)
        </div>
      )}

      {data && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SideCard title="매출 (ISSUE)" side={data.sales} accent="emerald" />
          <SideCard title="매입 (RECEIVE)" side={data.purchase} accent="sky" />
        </div>
      )}

      {/* 납부세액 강조 */}
      {data && data.vat_type !== "EXEMPT" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="grid grid-cols-3 gap-4 text-center">
            <Stat label="매출세액" value={won(data.output_vat)} />
            <Stat label="매입세액" value={`− ${won(data.input_vat)}`} />
            <Stat
              label={data.vat_type === "SIMPLIFIED" ? "간이 추정 납부세액" : "납부(환급)세액"}
              value={`${won(payableShown(data))} 원`}
              strong
              refund={Number(payableShown(data)) < 0}
            />
          </div>
          {data.vat_type === "SIMPLIFIED" && data.simplified && (
            <p className="mt-4 rounded-md bg-slate-50 px-3 py-2 text-[12px] leading-relaxed text-slate-500">
              간이과세 추정 = 공급대가 {won(data.simplified.supply_with_vat)} ×{" "}
              {(Number(data.simplified.value_added_rate) * 100).toFixed(0)}% × 10% − 매입세액공제{" "}
              {won(data.simplified.input_deduction)} ={" "}
              <b className="text-slate-700">{won(data.simplified.estimated)} 원</b>
              <br />
              ※ 부가가치율은 업종별로 다릅니다. 위 금액은 입력한 비율 기준 참고용 추정입니다.
            </p>
          )}
          {data.vat_type === "GENERAL" && Number(data.payable) < 0 && (
            <p className="mt-3 text-center text-[12px] text-blue-600">
              매입세액이 매출세액보다 커 환급 대상입니다.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function payableShown(data: VatSummary): string {
  return data.payable;
}

function Stat({
  label,
  value,
  strong,
  refund,
}: {
  label: string;
  value: string;
  strong?: boolean;
  refund?: boolean;
}) {
  return (
    <div>
      <p className="text-[12px] text-slate-400">{label}</p>
      <p
        className={`mt-1 font-semibold tabular-nums ${
          strong ? "text-[22px]" : "text-[17px]"
        } ${refund ? "text-blue-600" : strong ? "text-indigo-700" : "text-slate-700"}`}
      >
        {value}
      </p>
    </div>
  );
}

function SideCard({
  title,
  side,
  accent,
}: {
  title: string;
  side: VatSummary["sales"];
  accent: "emerald" | "sky";
}) {
  const bar = accent === "emerald" ? "bg-emerald-500" : "bg-sky-500";
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center gap-2">
        <span className={`h-3 w-1.5 rounded ${bar}`} />
        <h3 className="text-[14px] font-semibold text-slate-700">{title}</h3>
        <span className="ml-auto text-[12px] text-slate-400">{side.count}건</span>
      </div>
      <table className="w-full text-[13px]">
        <tbody>
          <Row label="과세 공급가액" value={won(side.taxable_supply)} />
          <Row label="과세 세액" value={won(side.taxable_vat)} />
          <Row label="영세율 공급가액" value={won(side.zero_supply)} />
          <Row label="면세 공급가액" value={won(side.exempt_supply)} />
          <Row label="공급가액 합계" value={won(side.total_supply)} bold />
        </tbody>
      </table>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <tr className="border-t border-slate-100">
      <td className="py-1.5 text-slate-500">{label}</td>
      <td className={`py-1.5 text-right tabular-nums ${bold ? "font-semibold text-slate-800" : "text-slate-700"}`}>
        {value}
      </td>
    </tr>
  );
}

function printReport(
  companyName: string,
  data: VatSummary | null | undefined,
  start: string,
  end: string
) {
  if (!data) return;
  const sideRows = (s: VatSummary["sales"]) =>
    `<tr><td>과세 공급가액</td><td class="r">${won(s.taxable_supply)}</td></tr>
     <tr><td>과세 세액</td><td class="r">${won(s.taxable_vat)}</td></tr>
     <tr><td>영세율 공급가액</td><td class="r">${won(s.zero_supply)}</td></tr>
     <tr><td>면세 공급가액</td><td class="r">${won(s.exempt_supply)}</td></tr>
     <tr><td><b>공급가액 합계</b></td><td class="r"><b>${won(s.total_supply)}</b></td></tr>`;
  const payRow =
    data.vat_type === "EXEMPT"
      ? `<tr><td>구분</td><td class="r">면세사업자 — 신고 대상 아님</td></tr>`
      : data.vat_type === "SIMPLIFIED"
      ? `<tr><td>매출세액</td><td class="r">${won(data.output_vat)}</td></tr>
         <tr><td>매입세액</td><td class="r">${won(data.input_vat)}</td></tr>
         <tr><td><b>간이 추정 납부세액</b></td><td class="r"><b>${won(data.payable)}</b></td></tr>`
      : `<tr><td>매출세액</td><td class="r">${won(data.output_vat)}</td></tr>
         <tr><td>매입세액</td><td class="r">${won(data.input_vat)}</td></tr>
         <tr><td><b>납부(환급)세액</b></td><td class="r"><b>${won(data.payable)}</b></td></tr>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>부가세 신고</title>
<style>body{font-family:'Malgun Gothic',sans-serif;padding:24px;color:#1e293b}h2{margin:0 0 4px}p{margin:0 0 16px;color:#64748b;font-size:13px}
h3{font-size:13px;margin:18px 0 6px}table{width:100%;border-collapse:collapse;font-size:12px}
th,td{border:1px solid #cbd5e1;padding:5px 8px}th{background:#f1f5f9;text-align:left}.r{text-align:right}</style></head><body>
<h2>${companyName} 부가가치세 신고 요약</h2>
<p>과세유형: ${VAT_TYPE_LABEL[data.vat_type] ?? data.vat_type} &nbsp;|&nbsp; 기간: ${start} ~ ${end}</p>
<h3>매출 (${data.sales.count}건)</h3>
<table>${sideRows(data.sales)}</table>
<h3>매입 (${data.purchase.count}건)</h3>
<table>${sideRows(data.purchase)}</table>
<h3>납부세액</h3>
<table>${payRow}</table>
${data.vat_type === "SIMPLIFIED" ? '<p style="margin-top:10px;font-size:11px">※ 간이과세 추정치이며 업종별 부가가치율에 따라 실제 세액과 다를 수 있습니다.</p>' : ""}
</body></html>`;
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
}
