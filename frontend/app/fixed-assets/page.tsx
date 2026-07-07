"use client";

import { useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import {
  useDepreciation,
  useCreateFixedAsset,
  useDeleteFixedAsset,
  type DepreciationSummary,
  type DepreciationRow,
} from "@/lib/hooks/useFixedAssets";
import { formatKRW } from "@/lib/format";

const won = (v: string | number) => formatKRW(Number(v));
const thisYear = new Date().getFullYear();

const ASSET_ACCOUNTS = [
  { code: "0208", name: "차량운반구" },
  { code: "0212", name: "비품" },
  { code: "0240", name: "소프트웨어" },
];

function errDetail(e: unknown): string {
  return (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "처리 실패";
}

export default function FixedAssetsPage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const [year, setYear] = useState(thisYear);
  const { data, isLoading } = useDepreciation(selectedDbId, year);
  const create = useCreateFixedAsset();
  const del = useDeleteFixedAsset();
  const [showForm, setShowForm] = useState(false);

  if (selectedDbId == null) {
    return (
      <div className="flex h-64 items-center justify-center text-[14px] text-slate-400">
        상단에서 업체를 선택하세요.
      </div>
    );
  }

  async function onDelete(id: number, name: string) {
    if (!confirm(`'${name}' 자산을 삭제하시겠습니까?`)) return;
    try {
      await del.mutateAsync(id);
    } catch (e) {
      alert(errDetail(e));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
        >
          {[thisYear + 1, thisYear, thisYear - 1, thisYear - 2].map((y) => (
            <option key={y} value={y}>{y}년</option>
          ))}
        </select>
        <span className="text-[13px] font-semibold text-slate-700">{companyName}</span>
        <span className="text-[12px] text-slate-400">고정자산 · 감가상각 (정액법)</span>
        <div className="ml-auto flex gap-2">
          <button
            onClick={() => printReport(data)}
            disabled={!data}
            className="rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-[12px] text-indigo-700 hover:bg-indigo-100 disabled:opacity-40"
          >
            인쇄
          </button>
          <button
            onClick={() => setShowForm(true)}
            className="rounded-md bg-indigo-600 px-3 py-1.5 text-[12px] font-medium text-white hover:bg-indigo-700"
          >
            + 자산 등록
          </button>
        </div>
      </div>

      {/* 합계 카드 */}
      {data && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <SummaryCard label="취득가액 합계" value={data.total_cost} />
          <SummaryCard label={`${year}년 상각비`} value={data.total_depreciation_this_year} />
          <SummaryCard label="감가상각누계액" value={data.total_accumulated} />
          <SummaryCard label="장부가액 합계" value={data.total_book_value} strong />
        </div>
      )}

      {isLoading && <p className="text-[13px] text-slate-400">불러오는 중…</p>}

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <table className="min-w-full text-left text-[12px]">
          <thead>
            <tr className="border-b border-slate-100 text-[11px] uppercase text-slate-400">
              <th className="px-3 py-2 font-medium">자산명</th>
              <th className="px-3 py-2 font-medium">계정</th>
              <th className="px-3 py-2 font-medium">취득일</th>
              <th className="px-3 py-2 text-right font-medium">취득가액</th>
              <th className="px-3 py-2 text-center font-medium">내용연수</th>
              <th className="px-3 py-2 text-right font-medium">{year}년 상각비</th>
              <th className="px-3 py-2 text-right font-medium">상각누계</th>
              <th className="px-3 py-2 text-right font-medium">장부가액</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {!data || data.rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                  등록된 고정자산이 없습니다. "자산 등록"으로 추가하세요.
                </td>
              </tr>
            ) : (
              data.rows.map((r) => (
                <Row key={r.asset_id} r={r} onDelete={() => onDelete(r.asset_id, r.name)} />
              ))
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <AssetForm
          companyId={selectedDbId}
          onClose={() => setShowForm(false)}
          onSubmit={async (payload) => {
            try {
              await create.mutateAsync(payload);
              setShowForm(false);
            } catch (e) {
              alert(errDetail(e));
            }
          }}
          pending={create.isPending}
        />
      )}
    </div>
  );
}

function SummaryCard({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`mt-1 font-semibold tabular-nums ${strong ? "text-[18px] text-indigo-700" : "text-[15px] text-slate-700"}`}>
        {won(value)}
      </div>
    </div>
  );
}

function Row({ r, onDelete }: { r: DepreciationRow; onDelete: () => void }) {
  return (
    <tr className="border-b border-slate-50">
      <td className="px-3 py-2 text-slate-700">
        {r.name}
        {r.fully_depreciated && <span className="ml-1 text-[10px] text-slate-400">(상각완료)</span>}
      </td>
      <td className="px-3 py-2 font-mono text-slate-500">{r.asset_account_code}</td>
      <td className="px-3 py-2 text-slate-600">{r.acquisition_date}</td>
      <td className="px-3 py-2 text-right tabular-nums text-slate-700">{won(r.acquisition_cost)}</td>
      <td className="px-3 py-2 text-center text-slate-600">{r.useful_life_years}년</td>
      <td className="px-3 py-2 text-right tabular-nums text-rose-600">{won(r.depreciation_this_year)}</td>
      <td className="px-3 py-2 text-right tabular-nums text-slate-600">{won(r.accumulated_depreciation)}</td>
      <td className="px-3 py-2 text-right font-medium tabular-nums text-slate-800">{won(r.book_value)}</td>
      <td className="px-3 py-2 text-right">
        <button onClick={onDelete} className="text-[11px] text-slate-400 hover:text-rose-600">삭제</button>
      </td>
    </tr>
  );
}

function AssetForm({
  companyId,
  onClose,
  onSubmit,
  pending,
}: {
  companyId: number;
  onClose: () => void;
  onSubmit: (p: {
    company_id: number;
    name: string;
    asset_account_code: string;
    acquisition_date: string;
    acquisition_cost: number;
    salvage_value: number;
    useful_life_years: number;
    memo?: string;
  }) => void;
  pending: boolean;
}) {
  const [f, setF] = useState({
    name: "",
    asset_account_code: "0212",
    acquisition_date: new Date().toISOString().slice(0, 10),
    acquisition_cost: "",
    salvage_value: "",
    useful_life_years: "5",
    memo: "",
  });
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));
  const num = (v: string) => Number(v.replace(/,/g, "")) || 0;

  function submit() {
    if (!f.name.trim()) return alert("자산명을 입력하세요.");
    if (num(f.acquisition_cost) <= 0) return alert("취득가액을 입력하세요.");
    onSubmit({
      company_id: companyId,
      name: f.name.trim(),
      asset_account_code: f.asset_account_code,
      acquisition_date: f.acquisition_date,
      acquisition_cost: num(f.acquisition_cost),
      salvage_value: num(f.salvage_value),
      useful_life_years: Number(f.useful_life_years) || 5,
      memo: f.memo.trim() || undefined,
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">고정자산 등록</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>
        <div className="space-y-3">
          <Field label="자산명">
            <input value={f.name} onChange={(e) => set("name", e.target.value)} className="inp" placeholder="예: 노트북, 업무용 차량" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="계정과목">
              <select value={f.asset_account_code} onChange={(e) => set("asset_account_code", e.target.value)} className="inp">
                {ASSET_ACCOUNTS.map((a) => <option key={a.code} value={a.code}>{a.name} ({a.code})</option>)}
              </select>
            </Field>
            <Field label="취득일">
              <input type="date" value={f.acquisition_date} onChange={(e) => set("acquisition_date", e.target.value)} className="inp" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="취득가액">
              <input inputMode="numeric" value={f.acquisition_cost} onChange={(e) => set("acquisition_cost", e.target.value.replace(/[^0-9]/g, ""))} className="inp text-right" placeholder="0" />
            </Field>
            <Field label="잔존가액">
              <input inputMode="numeric" value={f.salvage_value} onChange={(e) => set("salvage_value", e.target.value.replace(/[^0-9]/g, ""))} className="inp text-right" placeholder="0" />
            </Field>
          </div>
          <Field label="내용연수(년)">
            <input inputMode="numeric" value={f.useful_life_years} onChange={(e) => set("useful_life_years", e.target.value.replace(/[^0-9]/g, ""))} className="inp text-right" />
          </Field>
          <Field label="메모">
            <input value={f.memo} onChange={(e) => set("memo", e.target.value)} className="inp" />
          </Field>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50">취소</button>
          <button onClick={submit} disabled={pending} className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700 disabled:opacity-50">
            {pending ? "저장 중..." : "등록"}
          </button>
        </div>
      </div>
      <style jsx>{`
        :global(.inp) {
          margin-top: 4px;
          width: 100%;
          border-radius: 6px;
          border: 1px solid rgb(203 213 225);
          padding: 6px 8px;
          font-size: 13px;
        }
      `}</style>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-[12px] text-slate-500">{label}</label>
      {children}
    </div>
  );
}

function printReport(data: DepreciationSummary | null | undefined) {
  if (!data) return;
  const rows = data.rows
    .map(
      (r) =>
        `<tr><td>${r.name}</td><td>${r.asset_account_code}</td><td>${r.acquisition_date}</td><td class="r">${won(r.acquisition_cost)}</td><td style="text-align:center">${r.useful_life_years}년</td><td class="r">${won(r.depreciation_this_year)}</td><td class="r">${won(r.accumulated_depreciation)}</td><td class="r">${won(r.book_value)}</td></tr>`
    )
    .join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>감가상각</title>
<style>body{font-family:'Malgun Gothic',sans-serif;padding:24px;color:#1e293b}h2{margin:0 0 4px}p{margin:0 0 14px;color:#64748b;font-size:12px}
table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #cbd5e1;padding:5px 8px}th{background:#f1f5f9;text-align:left}.r{text-align:right}
tfoot td{background:#f8fafc;font-weight:600}</style></head><body>
<h2>${data.company_name} 고정자산 감가상각명세서 (${data.year}년, 정액법)</h2>
<p>취득가액 합계 ${won(data.total_cost)} · ${data.year}년 상각비 ${won(data.total_depreciation_this_year)} · 누계 ${won(data.total_accumulated)} · 장부가액 ${won(data.total_book_value)}</p>
<table><thead><tr><th>자산명</th><th>계정</th><th>취득일</th><th class="r">취득가액</th><th>내용연수</th><th class="r">당기상각비</th><th class="r">상각누계</th><th class="r">장부가액</th></tr></thead>
<tbody>${rows || '<tr><td colspan="8" style="text-align:center;color:#94a3b8">자산 없음</td></tr>'}</tbody>
<tfoot><tr><td colspan="3">합계</td><td class="r">${won(data.total_cost)}</td><td></td><td class="r">${won(data.total_depreciation_this_year)}</td><td class="r">${won(data.total_accumulated)}</td><td class="r">${won(data.total_book_value)}</td></tr></tfoot>
</table></body></html>`;
  const w = window.open("", "_blank", "width=980,height=720");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
}
