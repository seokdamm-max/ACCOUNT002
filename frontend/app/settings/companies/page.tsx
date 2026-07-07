"use client";

import { useState } from "react";
import {
  useCompanies,
  useDeleteCompany,
  useUpdateCompany,
  type Company,
} from "@/lib/hooks/useCompanies";
import { bizTypeLabel, vatTypeLabel } from "@/constants/bizTypes";
import CompanyRegisterModal from "@/components/companies/CompanyRegisterModal";

export default function CompaniesPage() {
  const { data: companies = [], isLoading } = useCompanies(undefined); // 전체(활성+비활성)
  const del = useDeleteCompany();
  const update = useUpdateCompany();

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);

  const active = companies.filter((c) => c.is_active);
  const inactive = companies.filter((c) => !c.is_active);

  const closeModal = () => {
    setCreateOpen(false);
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-slate-500">
          활성 {active.length}개 · 비활성 {inactive.length}개
        </p>
        <button
          onClick={() => setCreateOpen(true)}
          className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700"
        >
          업체 등록
        </button>
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-[13px] text-slate-400">불러오는 중...</div>
      ) : companies.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 py-12 text-center text-[13px] text-slate-400">
          등록된 업체가 없습니다.
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <table className="min-w-full text-[13px]">
            <thead className="bg-slate-50 text-left text-[12px] text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">코드</th>
                <th className="px-4 py-2.5 font-medium">업체명</th>
                <th className="px-4 py-2.5 font-medium">조직형태</th>
                <th className="px-4 py-2.5 font-medium">과세유형</th>
                <th className="px-4 py-2.5 font-medium">사업자번호</th>
                <th className="px-4 py-2.5 font-medium">상태</th>
                <th className="px-4 py-2.5 font-medium text-right">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {companies.map((c) => (
                <tr key={c.id} className={c.is_active ? "" : "bg-slate-50/60 text-slate-400"}>
                  <td className="px-4 py-2.5 font-mono text-[12px]">{c.code}</td>
                  <td className="px-4 py-2.5 text-slate-700">{c.name}</td>
                  <td className="px-4 py-2.5 text-slate-600">{bizTypeLabel(c.biz_type)}</td>
                  <td className="px-4 py-2.5 text-slate-600">{vatTypeLabel(c.vat_type)}</td>
                  <td className="px-4 py-2.5 text-slate-500">{c.biz_reg_no}</td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                        c.is_active ? "bg-green-100 text-green-700" : "bg-slate-200 text-slate-500"
                      }`}
                    >
                      {c.is_active ? "활성" : "비활성"}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => setEditing(c)}
                        className="rounded-md border border-slate-300 px-3 py-1 text-[12px] text-slate-600 hover:bg-slate-50"
                      >
                        수정
                      </button>
                      {c.is_active ? (
                        <button
                          onClick={() => {
                            if (confirm(`"${c.name}" 업체를 삭제(비활성)하시겠습니까?\n회계 이력은 보존됩니다.`)) {
                              del.mutate(c.id);
                            }
                          }}
                          disabled={del.isPending}
                          className="rounded-md px-3 py-1 text-[12px] text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          삭제
                        </button>
                      ) : (
                        <button
                          onClick={() => update.mutate({ id: c.id, patch: { is_active: true } })}
                          disabled={update.isPending}
                          className="rounded-md px-3 py-1 text-[12px] text-indigo-600 hover:bg-indigo-50 disabled:opacity-50"
                        >
                          복구
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-[11px] text-slate-400">
        ※ 삭제는 소프트 삭제(비활성화)입니다. 회계·세무 이력 보존을 위해 데이터는 유지되며, 목록·대시보드에서 숨겨집니다. 필요 시 "복구"로 되살릴 수 있습니다.
      </p>

      <CompanyRegisterModal
        open={createOpen || !!editing}
        company={editing}
        onClose={closeModal}
      />
    </div>
  );
}
