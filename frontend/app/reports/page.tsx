"use client";

import { useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import { useIncomeStatement, useBalanceSheet, useConsolidated, useCashFlow } from "@/lib/hooks/useReports";
import IncomeStatement from "@/components/reports/IncomeStatement";
import BalanceSheet from "@/components/reports/BalanceSheet";
import CashFlow from "@/components/reports/CashFlow";
import Consolidated from "@/components/reports/Consolidated";
import { api } from "@/lib/api";

type TabType = "income" | "balance" | "cash-flow" | "consolidated";

const TABS: { id: TabType; label: string }[] = [
  { id: "income", label: "손익계산서" },
  { id: "balance", label: "재무상태표" },
  { id: "cash-flow", label: "현금흐름표" },
  { id: "consolidated", label: "통합" },
];

export default function ReportsPage() {
  const { selectedDbId, companyName } = useCurrentCompany();

  const now = new Date();
  const [tab, setTab] = useState<TabType>("income");
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState<number | undefined>(undefined);
  const [pdfLoading, setPdfLoading] = useState(false);

  const companyDbId = selectedDbId ?? 0; // 미선택 시 조회 비활성(훅 enabled: companyId>0)

  const { data: incomeData, isLoading: incomeLoading } = useIncomeStatement(companyDbId, year, month);
  const { data: balanceData, isLoading: balanceLoading } = useBalanceSheet(companyDbId);
  const { data: cashFlowData, isLoading: cashFlowLoading } = useCashFlow(companyDbId, year, month);
  const { data: consolidatedData, isLoading: consolidatedLoading } = useConsolidated(year, month);

  async function handlePdf() {
    setPdfLoading(true);
    try {
      const reportType =
        tab === "income" ? "income-statement" :
        tab === "balance" ? "balance-sheet" :
        tab === "cash-flow" ? "cash-flow" : "consolidated";

      const payload: Record<string, unknown> = { report_type: reportType, year };
      if (tab !== "consolidated") payload.company_id = companyDbId;
      if (month !== undefined) payload.month = month;

      const res = await api.post("/reports/generate-pdf", payload, { responseType: "blob" });
      const contentType = (res.headers as Record<string, string>)["content-type"] ?? "application/pdf";
      const url = URL.createObjectURL(new Blob([res.data as BlobPart], { type: contentType }));
      window.open(url, "_blank");
    } catch {
      alert("PDF 생성 중 오류가 발생했습니다.");
    } finally {
      setPdfLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-0.5 rounded-md border border-slate-300 bg-white p-0.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded px-3 py-1 text-[12px] font-medium transition-colors ${
                tab === t.id ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <select
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[13px]"
        >
          {[2024, 2025, 2026].map((y) => (
            <option key={y} value={y}>{y}년</option>
          ))}
        </select>
        <select
          value={month ?? ""}
          onChange={(e) => setMonth(e.target.value ? Number(e.target.value) : undefined)}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[13px]"
        >
          <option value="">전체 (연간)</option>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <option key={m} value={m}>{m}월</option>
          ))}
        </select>

        {tab !== "consolidated" && (
          <span className="text-[12px] text-slate-400">대상: {companyName}</span>
        )}

        <button
          onClick={handlePdf}
          disabled={pdfLoading}
          className="ml-auto rounded-md border border-slate-300 bg-white px-4 py-1.5 text-[13px] text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {pdfLoading ? "생성 중..." : "PDF 출력"}
        </button>
      </div>

      {tab === "income" && <IncomeStatement data={incomeData} loading={incomeLoading} />}
      {tab === "balance" && <BalanceSheet data={balanceData} loading={balanceLoading} />}
      {tab === "cash-flow" && <CashFlow data={cashFlowData} loading={cashFlowLoading} />}
      {tab === "consolidated" && <Consolidated data={consolidatedData} loading={consolidatedLoading} />}
    </div>
  );
}
