"use client";

import { useRef, useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import {
  useSalesReceipts,
  useSalesSummary,
  useImportSales,
  useDeleteSales,
  type SalesType,
  type SalesSide,
} from "@/lib/hooks/useSalesReceipts";
import { formatKRW } from "@/lib/format";
import GuideBox from "@/components/common/GuideBox";

const won = (v: string | number) => formatKRW(Number(v));
const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
};
const TYPE_LABEL: Record<string, string> = { CARD: "카드매출", CASH_RECEIPT: "현금영수증" };

export default function SalesReceiptsPage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const [start, setStart] = useState(monthStart());
  const [end, setEnd] = useState(today());
  const [defaultType, setDefaultType] = useState<SalesType>("CARD");
  const { data: summary } = useSalesSummary(selectedDbId, start, end);
  const { data: rows = [], isLoading } = useSalesReceipts(selectedDbId, { start, end });
  const importSales = useImportSales();
  const del = useDeleteSales();
  const fileRef = useRef<HTMLInputElement>(null);

  if (selectedDbId == null) {
    return (
      <div className="flex h-64 items-center justify-center text-[14px] text-slate-400">
        상단에서 업체를 선택하세요.
      </div>
    );
  }

  async function handleImport(file: File | undefined) {
    if (!file || selectedDbId == null) return;
    try {
      const res = await importSales.mutateAsync({ companyId: selectedDbId, file, defaultType });
      alert(`등록 ${res.created}건${res.skipped ? `, 건너뜀 ${res.skipped}건` : ""}`);
    } catch (e) {
      alert((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "가져오기 실패");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function onDelete(id: number) {
    if (!confirm("이 매출 내역을 삭제하시겠습니까?")) return;
    try {
      await del.mutateAsync(id);
    } catch (e) {
      alert((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "삭제 실패");
    }
  }

  return (
    <div className="space-y-6">
      <GuideBox
        storageKey="sales-receipts"
        title="카드·현금매출 자료 준비·업로드 안내"
        steps={[
          "여신금융협회(카드매출)·홈택스(현금영수증)에서 해당 월 매출내역을 엑셀/CSV로 내려받으세요.",
          "'엑셀 가져오기'로 파일을 올리면 카드/현금 구분·금액이 자동 인식됩니다.",
          "파일에 구분 열이 없으면 상단에서 선택한 구분(카드/현금)으로 등록됩니다.",
        ]}
        note={
          <>
            <b>인식 컬럼</b>: 일자 · 구분(카드/현금) · 공급가액·부가세 또는 합계 · 가맹점 · 승인번호 · 카드사.
            합계만 있으면 공급가액/부가세를 자동 역산합니다(과세 10%).
          </>
        }
      />
      {/* 기간 + 업로드 */}
      <div className="flex flex-wrap items-center gap-3">
        <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
        <span className="text-slate-400">~</span>
        <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
        <span className="text-[13px] font-semibold text-slate-700">{companyName}</span>
        <div className="ml-auto flex items-center gap-2">
          <select value={defaultType} onChange={(e) => setDefaultType(e.target.value as SalesType)} className="rounded-md border border-slate-300 px-2 py-1.5 text-[12px]">
            <option value="CARD">카드매출</option>
            <option value="CASH_RECEIPT">현금영수증</option>
          </select>
          <input ref={fileRef} type="file" accept=".xlsx,.csv,.txt" className="hidden" onChange={(e) => handleImport(e.target.files?.[0])} />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={importSales.isPending}
            className="rounded-md bg-green-600 px-3 py-1.5 text-[12px] font-medium text-white hover:bg-green-700 disabled:opacity-50"
          >
            {importSales.isPending ? "가져오는 중…" : "엑셀 가져오기"}
          </button>
        </div>
      </div>

      <p className="text-[11px] text-slate-400">
        ※ 인식 컬럼: 일자 · 구분(카드/현금) · 공급가액·부가세 또는 합계 · 가맹점 · 승인번호 · 카드사. 구분 열이 없으면 위 선택값으로 등록됩니다.
        (추후 홈택스/카드사 API 연동으로 자동화 예정)
      </p>

      {/* 집계 카드 */}
      {summary && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <SideCard title="카드매출" side={summary.card} accent="indigo" />
          <SideCard title="현금영수증" side={summary.cash} accent="emerald" />
          <div className="rounded-xl border border-slate-300 bg-slate-50 p-4">
            <p className="text-[13px] font-semibold text-slate-700">합계</p>
            <table className="mt-2 w-full text-[13px]">
              <tbody>
                <RowKV k="공급가액" v={won(summary.total_supply)} />
                <RowKV k="부가세" v={won(summary.total_vat)} />
                <RowKV k="합계금액" v={won(summary.total_amount)} bold />
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 목록 */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <table className="min-w-full text-left text-[12px]">
          <thead>
            <tr className="border-b border-slate-100 text-[11px] uppercase text-slate-400">
              <th className="px-3 py-2 font-medium">일자</th>
              <th className="px-3 py-2 font-medium">구분</th>
              <th className="px-3 py-2 font-medium">가맹점/거래처</th>
              <th className="px-3 py-2 text-right font-medium">공급가액</th>
              <th className="px-3 py-2 text-right font-medium">부가세</th>
              <th className="px-3 py-2 text-right font-medium">합계</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                  {isLoading ? "불러오는 중…" : "내역이 없습니다. 엑셀 가져오기로 매출을 등록하세요."}
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="border-b border-slate-50">
                  <td className="px-3 py-2 text-slate-600">{r.sale_date}</td>
                  <td className="px-3 py-2">
                    <span className={`rounded px-1.5 py-0.5 text-[11px] ${r.sale_type === "CASH_RECEIPT" ? "bg-emerald-50 text-emerald-700" : "bg-indigo-50 text-indigo-700"}`}>
                      {TYPE_LABEL[r.sale_type] ?? r.sale_type}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-slate-700">{r.counterparty ?? "—"}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-700">{won(r.supply_amount)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-500">{won(r.vat_amount)}</td>
                  <td className="px-3 py-2 text-right font-medium tabular-nums text-slate-800">{won(r.total_amount)}</td>
                  <td className="px-3 py-2 text-right">
                    <button onClick={() => onDelete(r.id)} className="text-[11px] text-slate-400 hover:text-rose-600">삭제</button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SideCard({ title, side, accent }: { title: string; side: SalesSide; accent: "indigo" | "emerald" }) {
  const bar = accent === "indigo" ? "bg-indigo-500" : "bg-emerald-500";
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center gap-2">
        <span className={`h-3 w-1.5 rounded ${bar}`} />
        <h3 className="text-[13px] font-semibold text-slate-700">{title}</h3>
        <span className="ml-auto text-[12px] text-slate-400">{side.count}건</span>
      </div>
      <table className="w-full text-[13px]">
        <tbody>
          <RowKV k="공급가액" v={won(side.supply)} />
          <RowKV k="부가세" v={won(side.vat)} />
          <RowKV k="합계금액" v={won(side.total)} bold />
        </tbody>
      </table>
    </div>
  );
}

function RowKV({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <tr className="border-t border-slate-100">
      <td className="py-1 text-slate-500">{k}</td>
      <td className={`py-1 text-right tabular-nums ${bold ? "font-semibold text-slate-800" : "text-slate-700"}`}>{v}</td>
    </tr>
  );
}
