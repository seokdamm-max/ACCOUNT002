"use client";

import { useRef, useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import { api } from "@/lib/api";
import { buildPayrollLedgerHtml, type LedgerData } from "@/lib/payrollLedgerHtml";
import { useCalculatePayroll, useSimpleTaxStatus, useUploadSimpleTax } from "@/lib/hooks/usePayroll";
import PayrollTable from "@/components/payroll/PayrollTable";
import InsuranceCalculator from "@/components/payroll/InsuranceCalculator";
import InsuranceNoticePanel from "@/components/payroll/InsuranceNoticePanel";
import FreelancerPayment from "@/components/payroll/FreelancerPayment";
import GuideBox from "@/components/common/GuideBox";

export default function PayrollPage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const calc = useCalculatePayroll();
  const { data: taxStatus } = useSimpleTaxStatus();
  const uploadTax = useUploadSimpleTax();
  const taxFileRef = useRef<HTMLInputElement>(null);

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  async function onTaxFile(file: File | undefined) {
    if (!file) return;
    try {
      const res = await uploadTax.mutateAsync(file);
      alert(`간이세액표 등록 완료 (버전 ${res.version}, ${res.row_count}구간)\n이후 '급여 계산'부터 표 기준으로 소득세가 산출됩니다.`);
    } catch (e) {
      alert((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "간이세액표 등록 실패");
    } finally {
      if (taxFileRef.current) taxFileRef.current.value = "";
    }
  }

  async function runCalculate() {
    if (selectedDbId == null) return;
    try {
      const res = await calc.mutateAsync({ company_id: selectedDbId, year, month });
      alert(
        `${year}년 ${month}월 급여 계산 완료\n신규 ${res.calculated}건 · 갱신 ${res.updated}건 · 보존(승인/지급) ${res.skipped}건`
      );
    } catch (e) {
      alert(
        (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
          "급여 계산에 실패했습니다. (직원 등록 여부·마감 상태를 확인하세요)"
      );
    }
  }

  async function printLedger() {
    if (selectedDbId == null) return;
    try {
      const { data } = await api.get<LedgerData>("/payroll/ledger", {
        params: { company_id: selectedDbId, year, month },
      });
      const w = window.open("", "_blank", "width=1100,height=760");
      if (!w) {
        alert("팝업이 차단되었습니다. 브라우저에서 팝업을 허용한 뒤 다시 시도하세요.");
        return;
      }
      w.document.write(buildPayrollLedgerHtml(data));
      w.document.close();
      w.focus();
      setTimeout(() => w.print(), 400);
    } catch {
      alert("급여대장 출력에 실패했습니다.");
    }
  }

  async function downloadLedgerXlsx() {
    if (selectedDbId == null) return;
    try {
      const res = await api.get("/payroll/ledger.xlsx", {
        params: { company_id: selectedDbId, year, month },
        responseType: "blob",
      });
      const url = URL.createObjectURL(res.data as Blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `급여대장_${year}_${String(month).padStart(2, "0")}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      alert("엑셀 다운로드에 실패했습니다.");
    }
  }

  return (
    <div className="space-y-6">
      <GuideBox
        storageKey="payroll"
        title="급여 작성·계산 안내"
        steps={[
          "먼저 '직원 관리'에서 직원의 기본급·수당·부양가족·4대보험 가입여부를 등록하세요.",
          "연/월을 선택하고 '급여 계산'을 누르면 4대보험·소득세가 자동 계산됩니다. 필요 시 개별 금액을 수정할 수 있습니다.",
          "프리랜서(사업소득 3.3%)는 아래 '사업소득 지급' 탭에서 입력하세요.",
        ]}
        note={
          <>
            <b>간이세액표(xlsx)</b>를 등록하면 홈택스와 동일하게 원천세가 계산됩니다(미등록 시 근사식 사용).
            급여를 계산하면 <b>원천세·4대보험 신고자료가 자동 집계</b>되어 마감에 반영됩니다.
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[13px]"
        >
          {[2025, 2026].map((y) => (
            <option key={y} value={y}>{y}년</option>
          ))}
        </select>
        <select
          value={month}
          onChange={(e) => setMonth(Number(e.target.value))}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[13px]"
        >
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <option key={m} value={m}>{m}월</option>
          ))}
        </select>
        <span className="text-[12px] text-slate-400">대상: {companyName}</span>
        <div className="ml-auto flex gap-2">
          <button
            onClick={runCalculate}
            disabled={selectedDbId == null || calc.isPending}
            className="rounded-md bg-indigo-600 px-3 py-1.5 text-[13px] font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {calc.isPending ? "계산 중…" : "🧮 급여 계산"}
          </button>
          <button
            onClick={printLedger}
            disabled={selectedDbId == null}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[13px] text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            🖨️ 급여대장 출력
          </button>
          <button
            onClick={downloadLedgerXlsx}
            disabled={selectedDbId == null}
            className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-[13px] text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
          >
            ⬇️ 엑셀 다운로드
          </button>
        </div>
      </div>

      {/* 간이세액표 적재 상태 + 등록 */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-[12px]">
        <span className="font-medium text-slate-600">근로소득세 기준</span>
        {taxStatus?.loaded ? (
          <span className="rounded bg-emerald-50 px-2 py-0.5 text-emerald-700">
            간이세액표 {taxStatus.version} ({taxStatus.row_count?.toLocaleString()}구간) 적용 중
          </span>
        ) : (
          <span className="rounded bg-amber-50 px-2 py-0.5 text-amber-700">
            미등록 — 근사식 사용 (간이세액표를 등록하면 홈택스와 동일하게 계산됩니다)
          </span>
        )}
        <button
          onClick={() => taxFileRef.current?.click()}
          disabled={uploadTax.isPending}
          className="ml-auto rounded-md border border-slate-300 px-3 py-1 text-[12px] text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {uploadTax.isPending ? "등록 중…" : "📄 간이세액표 등록"}
        </button>
        <input
          ref={taxFileRef}
          type="file"
          accept=".xlsx,.xls"
          className="hidden"
          onChange={(e) => onTaxFile(e.target.files?.[0])}
        />
      </div>

      <InsuranceNoticePanel companyId={selectedDbId} year={year} month={month} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <PayrollTable companyDbId={selectedDbId} year={year} month={month} />
        </div>
        <div className="space-y-6">
          <InsuranceCalculator />
          <FreelancerPayment />
        </div>
      </div>
    </div>
  );
}
