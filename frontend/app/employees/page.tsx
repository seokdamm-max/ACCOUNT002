"use client";

import { useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import {
  useEmployees,
  useCreateEmployee,
  useUpdateEmployee,
  type Employee,
  type EmployeeCreate,
  type EmployeeUpdate,
} from "@/lib/hooks/useEmployees";
import EmployeeTable from "@/components/employees/EmployeeTable";
import EmployeeModal from "@/components/employees/EmployeeModal";
import GuideBox from "@/components/common/GuideBox";

export default function EmployeesPage() {
  const { selectedDbId, companyName } = useCurrentCompany();

  const [activeTab, setActiveTab] = useState<"active" | "resigned">("active");
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Employee | null>(null);

  const isActive = activeTab === "active";
  const { data: employees = [], isLoading } = useEmployees(
    selectedDbId ?? undefined,
    isActive
  );

  const createEmployee = useCreateEmployee();
  const updateEmployee = useUpdateEmployee();

  function openCreate() {
    setEditTarget(null);
    setModalOpen(true);
  }

  function openEdit(emp: Employee) {
    setEditTarget(emp);
    setModalOpen(true);
  }

  async function handleSubmit(
    data: EmployeeCreate | (EmployeeUpdate & { id: number })
  ) {
    if ("id" in data) {
      const { id, ...payload } = data;
      await updateEmployee.mutateAsync({ id, payload });
    } else {
      await createEmployee.mutateAsync(data as EmployeeCreate);
    }
  }

  if (selectedDbId == null) {
    return (
      <div className="py-16 text-center text-[13px] text-slate-400">
        상단에서 업체를 선택하세요.
      </div>
    );
  }
  const companyDbId = selectedDbId;

  return (
    <div className="space-y-4">
      <GuideBox
        storageKey="employees"
        title="직원 정보 등록 안내"
        steps={[
          "'직원 등록'에서 이름·입사일·기본급·수당·부양가족 수·4대보험 가입여부를 입력하세요.",
          "퇴사 시 해당 직원을 '퇴직' 처리하고 퇴사일을 입력하면 4대보험 상실신고 대상이 됩니다.",
          "여기 등록한 정보로 급여 계산·원천세·4대보험이 자동 산출됩니다(정확히 입력할수록 마감이 정확해집니다).",
        ]}
        note={
          <>
            주민등록번호·계좌번호는 <b>암호화 저장</b>됩니다. <b>입·퇴사일</b>은 4대보험 취득·상실 신고(사유 발생일로부터 14일 이내)의 기준일이 됩니다.
          </>
        }
      />
      <div className="flex items-center justify-between">
        <div className="flex gap-0.5 rounded-md border border-slate-300 bg-white p-0.5">
          {(["active", "resigned"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`rounded px-3 py-1 text-[12px] font-medium transition-colors ${
                activeTab === tab
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {tab === "active" ? "재직" : "퇴직"}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[12px] text-slate-400">대상: {companyName}</span>
          <button
            onClick={openCreate}
            className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700"
          >
            직원 등록
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-[13px] text-slate-400">불러오는 중...</div>
      ) : (
        <EmployeeTable employees={employees} onEdit={openEdit} />
      )}

      <EmployeeModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        employee={editTarget}
        companyId={companyDbId}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
