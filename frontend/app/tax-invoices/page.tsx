"use client";

import { useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import {
  useInvoices,
  useUnissued,
  useCreateInvoice,
  useDeleteInvoice,
} from "@/lib/hooks/useTaxInvoices";
import { formatKRW } from "@/lib/format";
import TaxInvoiceForm from "@/components/tax-invoices/TaxInvoiceForm";
import TaxInvoiceTable from "@/components/tax-invoices/TaxInvoiceTable";
import BizPartnerModal from "@/components/biz-partners/BizPartnerModal";
import PopbillCollectModal from "@/components/tax-invoices/PopbillCollectModal";
import GuideBox from "@/components/common/GuideBox";
import { useQueryClient } from "@tanstack/react-query";

export default function TaxInvoicesPage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const [year, setYear] = useState(new Date().getFullYear());
  const [showPartners, setShowPartners] = useState(false);
  const [showPopbill, setShowPopbill] = useState(false);
  const qc = useQueryClient();

  const { data: invoices = [], isLoading } = useInvoices(selectedDbId, year);
  const { data: unissued = [] } = useUnissued(selectedDbId);
  const create = useCreateInvoice(selectedDbId, year);
  const del = useDeleteInvoice(selectedDbId, year);

  const overdue = unissued.filter((u) => u.overdue);
  const imminent = unissued.filter((u) => u.imminent);

  return (
    <div className="space-y-6">
      <GuideBox
        storageKey="tax-invoices"
        steps={[
          "홈택스 전자세금계산서는 '홈택스 수집'(팝빌 연동) 버튼으로 해당 기간 매출·매입을 자동으로 가져옵니다.",
          "종이·수기 건은 '세금계산서 추가'에서 매출(발행)·매입(수취)을 구분해 입력하세요.",
          "공급가액·세액·합계와 거래처 사업자번호를 정확히 입력해야 부가세 신고에 그대로 반영됩니다.",
        ]}
        note={
          <>
            <b>매출</b> = 발행(ISSUE), <b>매입</b> = 수취(RECEIVE). 상단 <b>미발행 경고</b>의 기한(발급 다음 달 10일)을 넘기지 마세요.
            팝빌 연동은 <b>설정 → AI등록/팝빌</b>에서 등록합니다.
          </>
        }
      />
      {/* 미발행 경고 배너 */}
      {(overdue.length > 0 || imminent.length > 0) && (
        <div
          className={`rounded-lg border px-4 py-3 text-[13px] ${
            overdue.length > 0
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-amber-200 bg-amber-50 text-amber-700"
          }`}
        >
          ⚠️ 발행기한 경고 — 초과 {overdue.length}건 · 임박(D-7) {imminent.length}건.
          {overdue[0] && (
            <span className="ml-1 text-[12px]">
              (예: {overdue[0].issue_date} {formatKRW(Number(overdue[0].total_amount))},
              기한 {overdue[0].deadline} / {Math.abs(overdue[0].days_left)}일 초과)
            </span>
          )}
        </div>
      )}

      <div className="flex items-center gap-3">
        <select
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[13px]"
        >
          {[2025, 2026].map((y) => (
            <option key={y} value={y}>
              {y}년
            </option>
          ))}
        </select>
        <span className="text-[12px] text-slate-400">대상: {companyName}</span>
        <button
          onClick={() => setShowPopbill(true)}
          disabled={selectedDbId === null}
          className="ml-auto rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-[12px] text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
        >
          홈택스 수집(팝빌)
        </button>
        <button
          onClick={() => setShowPartners(true)}
          disabled={selectedDbId === null}
          className="rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-[12px] text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
        >
          거래처 관리
        </button>
      </div>

      {showPartners && selectedDbId !== null && (
        <BizPartnerModal companyId={selectedDbId} onClose={() => setShowPartners(false)} />
      )}
      {showPopbill && selectedDbId !== null && (
        <PopbillCollectModal
          companyId={selectedDbId}
          onClose={() => setShowPopbill(false)}
          onDone={() => qc.invalidateQueries({ queryKey: ["tax-invoices"] })}
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <TaxInvoiceForm
            companyDbId={selectedDbId}
            disabled={create.isPending}
            onSubmit={(body) => create.mutate(body)}
          />
        </div>
        <div className="lg:col-span-2">
          <TaxInvoiceTable
            invoices={invoices}
            loading={isLoading}
            onDelete={(id) => del.mutate(id)}
          />
        </div>
      </div>
    </div>
  );
}
