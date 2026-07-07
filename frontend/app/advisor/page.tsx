"use client";

import { useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import { useAdvisor, type AdvisorAlert, type AdvisorMetrics } from "@/lib/hooks/useAdvisor";
import { formatKRW } from "@/lib/format";

const won = (v: number) => formatKRW(Number(v));
const thisYear = new Date().getFullYear();

const LEVEL: Record<string, { cls: string; icon: string; label: string }> = {
  CRITICAL: { cls: "border-rose-200 bg-rose-50 text-rose-700", icon: "🔴", label: "긴급" },
  WARNING: { cls: "border-amber-200 bg-amber-50 text-amber-700", icon: "🟠", label: "주의" },
  INFO: { cls: "border-slate-200 bg-slate-50 text-slate-600", icon: "🔵", label: "정보" },
};

export default function AdvisorPage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const [year, setYear] = useState(thisYear);
  const [month, setMonth] = useState<number | undefined>(undefined);
  const { data, isFetching, refetch, isError } = useAdvisor(selectedDbId, year, month, false);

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
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
          {[thisYear, thisYear - 1, thisYear - 2].map((y) => <option key={y} value={y}>{y}년</option>)}
        </select>
        <select value={month ?? ""} onChange={(e) => setMonth(e.target.value ? Number(e.target.value) : undefined)} className="rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
          <option value="">전체 (연간)</option>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{m}월</option>)}
        </select>
        <span className="text-[13px] font-semibold text-slate-700">{companyName}</span>
        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="ml-auto rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {isFetching ? "분석 중…" : "🩺 분석 실행"}
        </button>
      </div>

      {!data && !isFetching && (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 py-16 text-center text-[13px] text-slate-400">
          기간을 선택하고 <b className="text-slate-600">분석 실행</b>을 누르면 재무·세무 진단을 보여드립니다.
        </div>
      )}
      {isError && <p className="text-[13px] text-rose-600">분석 중 오류가 발생했습니다.</p>}

      {data && (
        <>
          {/* 요약 */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-5">
            <div className="mb-2 flex items-center gap-2">
              <h3 className="text-[14px] font-semibold text-indigo-700">AI 진단 요약</h3>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] text-slate-500">
                {data.ai_status === "AI" ? "Claude 분석" : "규칙 기반 분석"}
              </span>
            </div>
            <p className="text-[13px] leading-relaxed text-slate-700">{data.summary}</p>
          </div>

          {/* 핵심 지표 */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Metric label="매출" value={won(data.metrics.revenue)} />
            <Metric label="순이익" value={won(data.metrics.net_income)} neg={data.metrics.net_income < 0} />
            <Metric label="영업현금흐름" value={won(data.metrics.operating_cash)} neg={data.metrics.operating_cash < 0} />
            <Metric label="자금(원화)" value={won(data.metrics.fund_krw_balance)} neg={data.metrics.fund_krw_balance < 0} />
            <Metric label={data.metrics.vat_payable >= 0 ? "부가세 납부예상" : "부가세 환급예상"} value={won(Math.abs(data.metrics.vat_payable))} />
            <Metric label="미발행 세계산서" value={`${data.metrics.unissued_count}건`} neg={data.metrics.unissued_overdue > 0} sub={data.metrics.unissued_overdue > 0 ? `기한초과 ${data.metrics.unissued_overdue}` : undefined} />
          </div>

          {/* 이상징후 */}
          <div>
            <h3 className="mb-2 text-[13px] font-semibold text-slate-700">이상징후 ({data.alerts.length})</h3>
            {data.alerts.length === 0 ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-700">
                ✓ 특별한 위험 신호가 없습니다.
              </div>
            ) : (
              <div className="space-y-2">
                {data.alerts.map((a, i) => <AlertRow key={i} a={a} />)}
              </div>
            )}
          </div>

          {/* 권고 */}
          <div>
            <h3 className="mb-2 text-[13px] font-semibold text-slate-700">권고사항</h3>
            <ul className="space-y-1.5">
              {data.recommendations.map((r, i) => (
                <li key={i} className="flex gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-[13px] text-slate-700">
                  <span className="text-indigo-500">›</span>{r}
                </li>
              ))}
            </ul>
          </div>

          <p className="text-[11px] text-slate-400">
            ※ 본 진단은 입력된 회계·세무 데이터(손익·현금흐름·부가세·자금·세금계산서·세무일정) 기반의 참고용입니다.
            {data.ai_status !== "AI" && " (ANTHROPIC_API_KEY 설정 시 Claude 서술형 분석으로 전환됩니다.)"}
          </p>
        </>
      )}
    </div>
  );
}

function Metric({ label, value, neg, sub }: { label: string; value: string; neg?: boolean; sub?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`mt-1 text-[14px] font-semibold tabular-nums ${neg ? "text-rose-600" : "text-slate-700"}`}>{value}</div>
      {sub && <div className="text-[10px] text-rose-500">{sub}</div>}
    </div>
  );
}

function AlertRow({ a }: { a: AdvisorAlert }) {
  const lv = LEVEL[a.level] ?? LEVEL.INFO;
  return (
    <div className={`flex items-start gap-2 rounded-lg border px-4 py-2.5 text-[13px] ${lv.cls}`}>
      <span>{lv.icon}</span>
      <div>
        <span className="font-medium">[{lv.label}] {a.title}</span>
        {a.detail && <span className="ml-1 opacity-80">— {a.detail}</span>}
      </div>
    </div>
  );
}
