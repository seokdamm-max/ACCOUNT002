"use client";

import { useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import {
  useYearEnd,
  fetchYearEndOne,
  type YearEndLine,
} from "@/lib/hooks/usePayroll";
import { formatKRW } from "@/lib/format";

const won = (v: string | number) => formatKRW(Number(v));
const thisYear = new Date().getFullYear();

function balanceLabel(l: { balance: string; is_refund: boolean }) {
  const n = Number(l.balance);
  if (n < 0) return { text: `환급 ${won(-n)}`, cls: "text-blue-600" };
  if (n > 0) return { text: `추가납부 ${won(n)}`, cls: "text-rose-600" };
  return { text: "정산 0", cls: "text-slate-500" };
}

export default function YearEndPage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const [year, setYear] = useState(thisYear);
  const { data, isLoading } = useYearEnd(selectedDbId, year);
  const [refine, setRefine] = useState<YearEndLine | null>(null);

  if (selectedDbId == null) {
    return (
      <div className="flex h-64 items-center justify-center text-[14px] text-slate-400">
        상단에서 업체를 선택하세요.
      </div>
    );
  }

  const totalBal = data ? Number(data.total_balance) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
          {[thisYear, thisYear - 1, thisYear - 2].map((y) => <option key={y} value={y}>{y}년 귀속</option>)}
        </select>
        <span className="text-[13px] font-semibold text-slate-700">{companyName}</span>
        <span className="text-[12px] text-slate-400">연말정산 간이 추계</span>
      </div>

      {data && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card label="결정세액 합계" value={won(data.total_decided)} />
          <Card label="기납부세액 합계" value={won(data.total_prepaid)} />
          <Card
            label={totalBal < 0 ? "환급 합계" : "추가납부 합계"}
            value={won(Math.abs(totalBal))}
            cls={totalBal < 0 ? "text-blue-600" : "text-rose-600"}
          />
        </div>
      )}

      {isLoading && <p className="text-[13px] text-slate-400">계산 중…</p>}

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <table className="min-w-full text-left text-[12px]">
          <thead>
            <tr className="border-b border-slate-100 text-[11px] uppercase text-slate-400">
              <th className="px-3 py-2 font-medium">성명</th>
              <th className="px-3 py-2 text-center font-medium">부양</th>
              <th className="px-3 py-2 text-right font-medium">연간 총급여</th>
              <th className="px-3 py-2 text-right font-medium">결정세액</th>
              <th className="px-3 py-2 text-right font-medium">기납부세액</th>
              <th className="px-3 py-2 text-right font-medium">정산</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {!data || data.lines.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400">재직 직원이 없거나 급여 데이터가 없습니다.</td></tr>
            ) : (
              data.lines.map((l) => {
                const b = balanceLabel(l);
                return (
                  <tr key={l.employee_id} className="border-b border-slate-50">
                    <td className="px-3 py-2 text-slate-700">{l.name} <span className="text-slate-400">{l.emp_no}</span></td>
                    <td className="px-3 py-2 text-center text-slate-600">{l.dependents}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-700">{won(l.gross_annual)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-700">{won(l.decided_tax)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-600">{won(l.prepaid_tax)}</td>
                    <td className={`px-3 py-2 text-right font-medium tabular-nums ${b.cls}`}>{b.text}</td>
                    <td className="px-3 py-2 text-right">
                      <button onClick={() => setRefine(l)} className="text-[11px] text-indigo-500 hover:text-indigo-700">상세·보정</button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-[11px] leading-relaxed text-slate-500">
        ※ 간이 추계입니다. 연간 총급여·기납부세액(원천징수 소득세)은 급여 데이터에서 자동 집계하고, 근로소득공제·인적공제(부양가족)·근로소득세액공제를 적용합니다.
        의료비·교육비·기부금·신용카드·연금계좌 등 추가 공제는 "상세·보정"에서 금액으로 직접 반영하세요.
      </p>

      {refine && (
        <RefineModal
          companyId={selectedDbId}
          year={year}
          line={refine}
          onClose={() => setRefine(null)}
        />
      )}
    </div>
  );
}

function Card({ label, value, cls }: { label: string; value: string; cls?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`mt-1 text-[18px] font-semibold tabular-nums ${cls ?? "text-slate-700"}`}>{value}</div>
    </div>
  );
}

function RefineModal({
  companyId,
  year,
  line,
  onClose,
}: {
  companyId: number;
  year: number;
  line: YearEndLine;
  onClose: () => void;
}) {
  const [extraInc, setExtraInc] = useState("");
  const [extraCredit, setExtraCredit] = useState("");
  const [result, setResult] = useState<YearEndLine>(line);
  const [loading, setLoading] = useState(false);
  const num = (v: string) => Number(v.replace(/,/g, "")) || 0;

  async function recompute() {
    setLoading(true);
    try {
      const r = await fetchYearEndOne(companyId, year, line.employee_id, num(extraInc), num(extraCredit));
      if (r) setResult(r);
    } finally {
      setLoading(false);
    }
  }

  const b = balanceLabel(result);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">{result.name} 연말정산 상세</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[12px] text-slate-500">추가 소득공제</label>
            <input inputMode="numeric" value={extraInc} onChange={(e) => setExtraInc(e.target.value.replace(/[^0-9]/g, ""))} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-right text-[13px]" placeholder="0" />
          </div>
          <div>
            <label className="block text-[12px] text-slate-500">추가 세액공제</label>
            <input inputMode="numeric" value={extraCredit} onChange={(e) => setExtraCredit(e.target.value.replace(/[^0-9]/g, ""))} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-right text-[13px]" placeholder="0" />
          </div>
        </div>
        <button onClick={recompute} disabled={loading} className="mt-3 w-full rounded-md bg-indigo-600 px-3 py-1.5 text-[12px] text-white hover:bg-indigo-700 disabled:opacity-50">
          {loading ? "재계산 중…" : "재계산"}
        </button>

        <table className="mt-4 w-full text-[13px]">
          <tbody>
            <KV k="연간 총급여" v={won(result.gross_annual)} />
            <KV k="근로소득공제" v={`− ${won(result.earned_income_deduction)}`} />
            <KV k="인적공제" v={`− ${won(result.personal_deduction)}`} />
            <KV k="추가 소득공제" v={`− ${won(result.extra_income_deduction)}`} />
            <KV k="과세표준" v={won(result.tax_base)} bold />
            <KV k="산출세액" v={won(result.computed_tax)} />
            <KV k="근로소득세액공제" v={`− ${won(result.earned_tax_credit)}`} />
            <KV k="추가 세액공제" v={`− ${won(result.extra_tax_credit)}`} />
            <KV k="결정세액" v={won(result.decided_tax)} bold />
            <KV k="기납부세액" v={`− ${won(result.prepaid_tax)}`} />
          </tbody>
        </table>
        <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <span className="text-[13px] font-medium text-slate-600">정산 결과</span>
          <span className={`text-[18px] font-bold tabular-nums ${b.cls}`}>{b.text}</span>
        </div>

        <div className="mt-4 flex justify-end">
          <button onClick={onClose} className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50">닫기</button>
        </div>
      </div>
    </div>
  );
}

function KV({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <tr className="border-t border-slate-100">
      <td className="py-1.5 text-slate-500">{k}</td>
      <td className={`py-1.5 text-right tabular-nums ${bold ? "font-semibold text-slate-800" : "text-slate-700"}`}>{v}</td>
    </tr>
  );
}
