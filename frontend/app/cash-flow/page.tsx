"use client";

import { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  PieChart, Pie, Cell,
  BarChart, Bar,
  ComposedChart, Line,
  LineChart,
  XAxis, YAxis, Tooltip, Legend, CartesianGrid,
} from "recharts";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import { useFundCurrencies } from "@/lib/hooks/useFundCurrencies";
import { useFundSummary, useFundForecast } from "@/lib/hooks/useFundAnalytics";
import { useRecurring, useDeleteRecurring, useRecurringSuggestions, type RecurringRule } from "@/lib/hooks/useRecurring";
import RecurringModal, { type RecurringPrefill } from "@/components/fund/RecurringModal";

const won = (n: number) => Math.round(Number(n) || 0).toLocaleString("ko-KR");
const PIE = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#06b6d4", "#8b5cf6", "#ec4899", "#84cc16", "#f97316", "#64748b"];
const PERIOD_LABEL: Record<string, string> = { MONTHLY: "매월", WEEKLY: "매주", YEARLY: "매년" };

const today = () => new Date().toISOString().slice(0, 10);
const sixMonthsAgoFirst = () => {
  const d = new Date();
  d.setMonth(d.getMonth() - 5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
};

function Card({ label, value, sub, accent = "slate" }: { label: string; value: string; sub?: string; accent?: string }) {
  const color: Record<string, string> = {
    slate: "text-slate-800", indigo: "text-indigo-700", green: "text-green-600", red: "text-red-600", amber: "text-amber-600",
  };
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="text-[12px] text-slate-400">{label}</div>
      <div className={`mt-1 text-xl font-bold ${color[accent] ?? color.slate}`}>{value}</div>
      {sub && <div className="mt-1 text-[11px] text-slate-400">{sub}</div>}
    </div>
  );
}

function ChartBox({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-2 text-[13px] font-medium text-slate-700">{title}</div>
      <div style={{ width: "100%", height: 240 }}>{children}</div>
    </div>
  );
}

export default function CashFlowPage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const { data: currencies = [] } = useFundCurrencies(selectedDbId);
  const [mode, setMode] = useState<"KRW" | "BY_CUR">("KRW"); // 원화 통합 / 통화별
  const [currency, setCurrency] = useState("KRW");
  const [start, setStart] = useState(sixMonthsAgoFirst());
  const [end, setEnd] = useState(today());
  const [modal, setModal] = useState<{ open: boolean; rule?: RecurringRule | null; prefill?: RecurringPrefill }>({ open: false });

  const krwMode = mode === "KRW";
  const baseParam = krwMode ? "KRW" : undefined;
  const curParam = krwMode ? undefined : currency;
  const dispCur = krwMode ? "KRW" : currency;

  const { data: summary } = useFundSummary(selectedDbId, start, end, curParam, baseParam);
  const { data: forecast } = useFundForecast(selectedDbId, curParam, 6, baseParam);
  const { data: rules = [] } = useRecurring(selectedDbId);
  const { data: suggestions = [] } = useRecurringSuggestions(selectedDbId);
  const delRule = useDeleteRecurring();

  const thisYm = today().slice(0, 7);
  const thisMonth = useMemo(() => summary?.monthly.find((m) => m.ym === thisYm), [summary, thisYm]);

  if (selectedDbId == null) {
    return <div className="py-16 text-center text-[13px] text-slate-400">상단에서 업체를 선택하세요.</div>;
  }

  const runwayTxt = forecast?.runway_months == null ? "∞ (순유입)" : `${forecast.runway_months} 개월`;
  const catData = (summary?.by_category ?? []).slice(0, 8);
  const cpData = (summary?.by_counterparty ?? []).slice(0, 8).map((c) => ({ name: c.counterparty, out: c.out }));
  const monthlyData = summary?.monthly ?? [];
  const projData = forecast?.projection ?? [];

  return (
    <div className="space-y-5 pb-24">
      {/* 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-800">자금 흐름 현황</h1>
          <p className="text-[12px] text-slate-500">
            {companyName} · 자금 사용 통계 · 향후 예측 · 런웨이
            {krwMode && forecast?.fx_rate ? (
              <span className="ml-1 text-slate-400">· USD/KRW {forecast.fx_rate.toLocaleString()} 기준{forecast.fx_rate_date ? ` (${forecast.fx_rate_date})` : ""}</span>
            ) : null}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* 원화 통합 / 통화별 토글 */}
          <div className="flex gap-0.5 rounded-md border border-slate-300 p-0.5">
            <button onClick={() => setMode("KRW")} className={`rounded px-2 py-1 text-[12px] ${krwMode ? "bg-indigo-600 text-white" : "text-slate-500"}`}>원화 통합</button>
            <button onClick={() => setMode("BY_CUR")} className={`rounded px-2 py-1 text-[12px] ${!krwMode ? "bg-indigo-600 text-white" : "text-slate-500"}`}>통화별</button>
          </div>
          {!krwMode && (
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
              {(currencies.length ? currencies.map((c) => c.code) : ["KRW"]).map((code) => <option key={code} value={code}>{code}</option>)}
            </select>
          )}
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1.5 text-[12px]" />
          <span className="text-[12px] text-slate-400">~</span>
          <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1.5 text-[12px]" />
        </div>
      </div>

      {/* 요약 카드 */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card label={`현재 잔액 (${dispCur}${krwMode ? " 환산" : ""})`} value={won(forecast?.current_balance ?? 0)} accent="indigo" />
        <Card label="이번 달 입금 / 출금" value={`${won(thisMonth?.in ?? 0)}`} sub={`출금 ${won(thisMonth?.out ?? 0)}`} accent="green" />
        <Card label="정기 월 순흐름" value={won(forecast?.monthly_net ?? 0)} sub={(forecast?.monthly_net ?? 0) >= 0 ? "순유입" : "순지출"} accent={(forecast?.monthly_net ?? 0) >= 0 ? "green" : "red"} />
        <Card label="자금 유지(런웨이)" value={runwayTxt} sub="정기결제 기준" accent="amber" />
      </div>

      {/* 차트 그리드 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartBox title="항목별 지출 비중">
          {catData.length === 0 ? <Empty /> : (
            <ResponsiveContainer>
              <PieChart>
                <Pie data={catData} dataKey="out" nameKey="category" cx="50%" cy="50%" innerRadius={50} outerRadius={85} paddingAngle={2}>
                  {catData.map((_, i) => <Cell key={i} fill={PIE[i % PIE.length]} />)}
                </Pie>
                <Tooltip formatter={(v) => won(Number(v)) + "원"} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartBox>

        <ChartBox title="거래처별 상위 지출">
          {cpData.length === 0 ? <Empty /> : (
            <ResponsiveContainer>
              <BarChart data={cpData} layout="vertical" margin={{ left: 12, right: 16 }}>
                <XAxis type="number" tickFormatter={(v) => `${Math.round(v / 10000)}만`} tick={{ fontSize: 10 }} />
                <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => won(Number(v)) + "원"} />
                <Bar dataKey="out" fill="#6366f1" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartBox>

        <ChartBox title="월별 입·출금 추이">
          {monthlyData.length === 0 ? <Empty /> : (
            <ResponsiveContainer>
              <ComposedChart data={monthlyData} margin={{ left: 4, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="ym" tick={{ fontSize: 10 }} />
                <YAxis tickFormatter={(v) => `${Math.round(v / 10000)}만`} tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v) => won(Number(v)) + "원"} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="in" name="입금" fill="#10b981" radius={[3, 3, 0, 0]} />
                <Bar dataKey="out" name="출금" fill="#ef4444" radius={[3, 3, 0, 0]} />
                <Line dataKey="net" name="순흐름" stroke="#6366f1" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </ChartBox>

        <ChartBox title="향후 예상 잔액 (정기결제 반영)">
          {projData.length === 0 ? <Empty /> : (
            <ResponsiveContainer>
              <LineChart data={projData} margin={{ left: 4, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="ym" tick={{ fontSize: 10 }} />
                <YAxis tickFormatter={(v) => `${Math.round(v / 10000)}만`} tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v) => won(Number(v)) + "원"} />
                <Line dataKey="balance" name="예상 잔액" stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartBox>
      </div>

      {/* 다가오는 결제 */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="mb-2 text-[13px] font-medium text-slate-700">다가오는 정기결제 (6개월)</div>
        {(forecast?.upcoming ?? []).length === 0 ? (
          <p className="py-4 text-center text-[12px] text-slate-400">예정된 정기결제가 없습니다.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {(forecast?.upcoming ?? []).slice(0, 16).map((u, i) => (
              <span key={i} className={`rounded-md border px-2 py-1 text-[11px] ${u.direction === "OUT" ? "border-red-200 bg-red-50 text-red-600" : "border-green-200 bg-green-50 text-green-700"}`}>
                {u.date.slice(5)} · {u.name} {u.direction === "OUT" ? "-" : "+"}{won(u.amount)}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 반복 지출 자동 감지(등록 후보) */}
      {suggestions.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/40">
          <div className="flex items-center justify-between border-b border-amber-100 px-4 py-2.5">
            <div className="text-[13px] font-medium text-amber-800">
              🔁 반복 지출 감지 — 정기결제 등록 후보 <span className="text-[11px] text-amber-600">({suggestions.length}건)</span>
            </div>
          </div>
          <div className="max-h-64 overflow-y-auto">
            <table className="w-full text-[13px]">
              <thead className="text-left text-[12px] text-slate-500">
                <tr>
                  <th className="px-4 py-1.5 font-medium">거래처</th>
                  <th className="px-4 py-1.5 font-medium">반복</th>
                  <th className="px-4 py-1.5 font-medium text-right">평균 금액</th>
                  <th className="px-4 py-1.5 font-medium">결제일</th>
                  <th className="px-4 py-1.5 font-medium text-right">등록</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-100">
                {suggestions.map((s, i) => (
                  <tr key={i}>
                    <td className="px-4 py-1.5 text-slate-700">{s.name}{s.category ? <span className="ml-1 text-[11px] text-slate-400">· {s.category}</span> : null}</td>
                    <td className="px-4 py-1.5 text-slate-500">{s.months}개월 / {s.occurrences}건</td>
                    <td className="px-4 py-1.5 text-right text-red-600">-{won(s.avg_amount)} {s.currency}</td>
                    <td className="px-4 py-1.5 text-slate-500">매월 {s.anchor_day}일</td>
                    <td className="px-4 py-1.5 text-right">
                      <button
                        onClick={() => setModal({ open: true, rule: null, prefill: {
                          name: s.name, direction: s.direction, currency: s.currency, amount: s.avg_amount,
                          category: s.category, counterparty: s.counterparty, period: s.period,
                          anchor_day: s.anchor_day, start_date: s.start_date,
                        } })}
                        className="rounded-md border border-indigo-300 bg-white px-2.5 py-1 text-[12px] text-indigo-700 hover:bg-indigo-50"
                      >
                        등록
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2 text-[11px] text-amber-700/80">
            최근 6개월 중 3개월 이상 반복된 출금을 감지했습니다. 등록하면 향후 예측·런웨이에 반영됩니다.
          </div>
        </div>
      )}

      {/* 정기결제 목록 */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
          <div className="text-[13px] font-medium text-slate-700">정기결제 목록</div>
          <button onClick={() => setModal({ open: true, rule: null })} className="rounded-md bg-indigo-600 px-3 py-1 text-[12px] text-white hover:bg-indigo-700">+ 정기결제 등록</button>
        </div>
        {rules.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-slate-400">등록된 정기결제가 없습니다. 임대료·급여·구독 등을 등록하면 예측에 반영됩니다.</p>
        ) : (
          <table className="w-full text-[13px]">
            <thead className="bg-slate-50 text-left text-[12px] text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">이름</th>
                <th className="px-4 py-2 font-medium">주기</th>
                <th className="px-4 py-2 font-medium text-right">금액</th>
                <th className="px-4 py-2 font-medium">구분</th>
                <th className="px-4 py-2 font-medium text-right">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rules.map((r) => (
                <tr key={r.id} className={r.is_active ? "" : "opacity-40"}>
                  <td className="px-4 py-2 text-slate-700">{r.name}</td>
                  <td className="px-4 py-2 text-slate-500">
                    {PERIOD_LABEL[r.period]}{r.period === "MONTHLY" && r.anchor_day ? ` ${r.anchor_day}일` : ""}
                  </td>
                  <td className={`px-4 py-2 text-right font-medium ${r.direction === "OUT" ? "text-red-600" : "text-green-700"}`}>
                    {r.direction === "OUT" ? "-" : "+"}{won(Number(r.amount))} {r.currency}
                  </td>
                  <td className="px-4 py-2 text-slate-500">{r.direction === "OUT" ? "지출" : "수입"}</td>
                  <td className="px-4 py-2 text-right">
                    <button onClick={() => setModal({ open: true, rule: r })} className="text-[12px] text-indigo-600 hover:underline">수정</button>
                    <button onClick={() => { if (confirm(`'${r.name}' 정기결제를 삭제할까요?`)) delRule.mutate(r.id); }} className="ml-2 text-[12px] text-slate-400 hover:text-rose-600">삭제</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modal.open && (
        <RecurringModal companyId={selectedDbId} rule={modal.rule} prefill={modal.prefill} onClose={() => setModal({ open: false })} />
      )}
    </div>
  );
}

function Empty() {
  return <div className="flex h-full items-center justify-center text-[12px] text-slate-400">데이터가 없습니다.</div>;
}
