"use client";

import { useEffect, useState } from "react";
import {
  type Employee,
  type EmpType,
  type EmployeeCreate,
  type EmployeeUpdate,
} from "@/lib/hooks/useEmployees";
import MoneyInput from "@/components/ui/MoneyInput";

type FormState = {
  emp_no: string;
  name: string;
  emp_type: EmpType;
  join_date: string;
  resign_date: string;
  department: string;
  position: string;
  base_salary: string;
  meal_allowance: string;
  transport_allowance: string;
  other_allowance: string;
  national_pension: boolean;
  health_insurance: boolean;
  employment_ins: boolean;
  accident_ins: boolean;
  tax_exempt_yn: boolean;
  dependents: string;
};

interface Props {
  open: boolean;
  onClose: () => void;
  employee?: Employee | null;
  companyId: number;
  onSubmit: (data: EmployeeCreate | (EmployeeUpdate & { id: number })) => Promise<void>;
}

const EMP_TYPES = [
  { value: "FULL_TIME", label: "정규직" },
  { value: "PART_TIME", label: "파트타임" },
  { value: "CONTRACT", label: "계약직" },
] as const;

const defaultForm: FormState = {
  emp_no: "",
  name: "",
  emp_type: "FULL_TIME",
  join_date: "",
  resign_date: "",
  department: "",
  position: "",
  base_salary: "",
  meal_allowance: "0",
  transport_allowance: "0",
  other_allowance: "0",
  national_pension: true,
  health_insurance: true,
  employment_ins: true,
  accident_ins: true,
  tax_exempt_yn: false,
  dependents: "1",
};

export default function EmployeeModal({ open, onClose, employee, companyId, onSubmit }: Props) {
  const isEdit = Boolean(employee);
  const [form, setForm] = useState<FormState>(defaultForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (employee) {
      setForm({
        emp_no: employee.emp_no,
        name: employee.name,
        emp_type: employee.emp_type,
        join_date: employee.join_date,
        resign_date: employee.resign_date ?? "",
        department: employee.department ?? "",
        position: employee.position ?? "",
        base_salary: String(employee.base_salary),
        meal_allowance: String(employee.meal_allowance),
        transport_allowance: String(employee.transport_allowance),
        other_allowance: String(employee.other_allowance),
        national_pension: employee.national_pension,
        health_insurance: employee.health_insurance,
        employment_ins: employee.employment_ins,
        accident_ins: employee.accident_ins,
        tax_exempt_yn: employee.tax_exempt_yn,
        dependents: String(employee.dependents),
      });
    } else {
      setForm(defaultForm);
    }
    setError("");
  }, [employee, open]);

  if (!open) return null;

  const set = (field: keyof FormState, value: unknown) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (isEdit && employee) {
        const payload: EmployeeUpdate & { id: number } = {
          id: employee.id,
          name: form.name,
          emp_type: form.emp_type,
          join_date: form.join_date,
          resign_date: form.resign_date || null,
          department: form.department || undefined,
          position: form.position || undefined,
          base_salary: Number(form.base_salary),
          meal_allowance: Number(form.meal_allowance),
          transport_allowance: Number(form.transport_allowance),
          other_allowance: Number(form.other_allowance),
          national_pension: form.national_pension,
          health_insurance: form.health_insurance,
          employment_ins: form.employment_ins,
          accident_ins: form.accident_ins,
          tax_exempt_yn: form.tax_exempt_yn,
          dependents: Number(form.dependents),
          is_active: !form.resign_date,
        };
        await onSubmit(payload);
      } else {
        const payload: EmployeeCreate = {
          company_id: companyId,
          // emp_no 미전송 → 서버가 업체코드+순번 자동 할당
          name: form.name,
          emp_type: form.emp_type,
          join_date: form.join_date,
          department: form.department || undefined,
          position: form.position || undefined,
          base_salary: Number(form.base_salary),
          meal_allowance: Number(form.meal_allowance),
          transport_allowance: Number(form.transport_allowance),
          other_allowance: Number(form.other_allowance),
          national_pension: form.national_pension,
          health_insurance: form.health_insurance,
          employment_ins: form.employment_ins,
          accident_ins: form.accident_ins,
          tax_exempt_yn: form.tax_exempt_yn,
          dependents: Number(form.dependents),
        };
        await onSubmit(payload);
      }
      onClose();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg ?? "저장 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">
            {isEdit ? "직원 수정" : "직원 등록"}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            {/* 사번 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">사번</label>
              {isEdit ? (
                <input
                  disabled
                  value={form.emp_no}
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-[13px] text-slate-400"
                />
              ) : (
                <div className="mt-1 flex h-[34px] items-center rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 text-[13px] text-slate-400">
                  자동 할당 (업체코드+순번)
                </div>
              )}
            </div>
            {/* 이름 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">이름 *</label>
              <input
                required
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
                placeholder="홍길동"
              />
            </div>
            {/* 고용형태 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">고용형태 *</label>
              <select
                value={form.emp_type}
                onChange={(e) => set("emp_type", e.target.value as EmpType)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
              >
                {EMP_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            {/* 입사일 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">입사일 *</label>
              <input
                required
                type="date"
                value={form.join_date}
                onChange={(e) => set("join_date", e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
              />
            </div>
            {/* 부서 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">부서</label>
              <input
                value={form.department}
                onChange={(e) => set("department", e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
                placeholder="개발팀"
              />
            </div>
            {/* 직책 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">직책</label>
              <input
                value={form.position}
                onChange={(e) => set("position", e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
                placeholder="대리"
              />
            </div>
            {/* 기본급 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">기본급 * (원)</label>
              <MoneyInput
                required
                value={form.base_salary}
                onChange={(v) => set("base_salary", v)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
                placeholder="3,000,000"
              />
            </div>
            {/* 부양가족 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">부양가족 수</label>
              <input
                type="number"
                min={0}
                value={form.dependents}
                onChange={(e) => set("dependents", e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
              />
            </div>
            {/* 식대 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">식대 (원)</label>
              <MoneyInput
                value={form.meal_allowance}
                onChange={(v) => set("meal_allowance", v)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
              />
            </div>
            {/* 교통비 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">교통비 (원)</label>
              <MoneyInput
                value={form.transport_allowance}
                onChange={(v) => set("transport_allowance", v)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
              />
            </div>
            {/* 기타수당 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">기타수당 (원)</label>
              <MoneyInput
                value={form.other_allowance}
                onChange={(v) => set("other_allowance", v)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
              />
            </div>
            {/* 퇴직일 (수정 모드만) */}
            {isEdit && (
              <div>
                <label className="block text-[12px] font-medium text-slate-700">
                  퇴직일 (입력 시 비활성 처리)
                </label>
                <input
                  type="date"
                  value={form.resign_date}
                  onChange={(e) => set("resign_date", e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
                />
              </div>
            )}
          </div>

          {/* 4대보험 */}
          <div>
            <div className="mb-2 text-[12px] font-medium text-slate-700">4대보험 가입</div>
            <div className="flex flex-wrap gap-4">
              {[
                { field: "national_pension", label: "국민연금" },
                { field: "health_insurance", label: "건강보험" },
                { field: "employment_ins", label: "고용보험" },
                { field: "accident_ins", label: "산재보험" },
                { field: "tax_exempt_yn", label: "세금면제" },
              ].map(({ field, label }) => (
                <label key={field} className="flex items-center gap-1.5 text-[12px] text-slate-700">
                  <input
                    type="checkbox"
                    checked={form[field as keyof FormState] as boolean}
                    onChange={(e) => set(field as keyof FormState, e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-[12px] text-red-600">{error}</p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {loading ? "저장 중..." : isEdit ? "수정" : "등록"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
