"use client";

import { useEffect, useState } from "react";
import { useCompanyStore } from "@/lib/store/companyStore";
import { useCompanies } from "@/lib/hooks/useCompanies";
import CompanyRegisterModal from "@/components/companies/CompanyRegisterModal";
import { bizBadgeClass, bizTypeLabel } from "@/constants/bizTypes";

export default function CompanySwitcher() {
  const selectedId = useCompanyStore((s) => s.selectedId);
  const setSelected = useCompanyStore((s) => s.setSelected);
  const { data: companies = [] } = useCompanies();
  const [modalOpen, setModalOpen] = useState(false);

  // 항상 한 업체만 선택. 미선택이거나 접근 불가 업체면 첫 업체로 자동 선택.
  useEffect(() => {
    if (companies.length === 0) return;
    const valid = selectedId !== null && companies.some((c) => c.id === selectedId);
    if (!valid) setSelected(companies[0].id);
  }, [companies, selectedId, setSelected]);

  const current = companies.find((c) => c.id === selectedId) ?? null;

  return (
    <div className="flex items-center gap-2">
      {current && (
        <span className={`hidden rounded-full px-2.5 py-1 text-[11px] font-medium sm:inline ${bizBadgeClass(current.biz_type)}`}>
          {bizTypeLabel(current.biz_type)}
        </span>
      )}

      <select
        value={selectedId ?? ""}
        onChange={(e) => setSelected(Number(e.target.value))}
        className="max-w-[160px] truncate rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[13px] text-slate-700 focus:border-indigo-500 focus:outline-none"
      >
        {companies.length === 0 && <option value="">업체 없음</option>}
        {companies.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>

      <button
        onClick={() => setModalOpen(true)}
        title="업체 등록"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-500 hover:bg-slate-50 hover:text-indigo-600"
      >
        +
      </button>

      <CompanyRegisterModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </div>
  );
}
