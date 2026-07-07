"use client";

import { useState } from "react";
import { calcInsurance } from "@/constants/taxRates";
import { formatKRW } from "@/lib/format";
import MoneyInput from "@/components/ui/MoneyInput";

const ROWS = [
  { key: "nationalPension", label: "국민연금" },
  { key: "healthInsurance", label: "건강보험" },
  { key: "ltcInsurance", label: "장기요양" },
  { key: "employmentIns", label: "고용보험" },
] as const;

export default function InsuranceCalculator() {
  const [pay, setPay] = useState(3_000_000);
  const r = calcInsurance(pay, "IT_SERVICE");

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-3 text-[13px] font-medium text-slate-700">
        4대보험 계산기
      </div>
      <label className="mb-3 block">
        <span className="text-[11px] uppercase text-slate-400">월 급여</span>
        <MoneyInput
          value={pay}
          onChange={(v) => setPay(v === "" ? 0 : Number(v))}
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-[13px] focus:border-indigo-500 focus:outline-none"
        />
      </label>
      <table className="w-full text-left">
        <thead>
          <tr className="text-[11px] uppercase text-slate-400">
            <th className="py-1">항목</th>
            <th className="py-1 text-right">직원 부담</th>
            <th className="py-1 text-right">사업주 부담</th>
          </tr>
        </thead>
        <tbody className="text-[12px] text-slate-700">
          {ROWS.map((row) => (
            <tr key={row.key} className="border-t border-slate-50">
              <td className="py-1.5">{row.label}</td>
              <td className="py-1.5 text-right">{formatKRW(r.employee[row.key])}</td>
              <td className="py-1.5 text-right">{formatKRW(r.employer[row.key])}</td>
            </tr>
          ))}
          <tr className="border-t border-slate-100">
            <td className="py-1.5 text-right text-slate-400">산재 (사업주)</td>
            <td className="py-1.5 text-right text-slate-300">—</td>
            <td className="py-1.5 text-right">{formatKRW(r.employer.accidentIns)}</td>
          </tr>
          <tr className="border-t border-slate-200 font-medium">
            <td className="py-2">합계</td>
            <td className="py-2 text-right text-indigo-700">
              {formatKRW(r.employee.total)}
            </td>
            <td className="py-2 text-right text-indigo-700">
              {formatKRW(r.employer.total)}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
