"use client";

import { type Employee, type EmpType } from "@/lib/hooks/useEmployees";

const EMP_TYPE_LABELS: Record<EmpType, string> = {
  FULL_TIME: "정규직",
  PART_TIME: "파트타임",
  CONTRACT: "계약직",
};

const fmt = (n: number) => n.toLocaleString("ko-KR") + "원";

interface Props {
  employees: Employee[];
  onEdit: (employee: Employee) => void;
}

export default function EmployeeTable({ employees, onEdit }: Props) {
  if (employees.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 py-12 text-center text-[13px] text-slate-400">
        직원이 없습니다.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full divide-y divide-slate-200 bg-white text-[13px]">
        <thead className="bg-slate-50">
          <tr>
            {["사번", "이름", "부서", "직책", "고용형태", "입사일", "기본급", ""].map((h) => (
              <th
                key={h}
                className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {employees.map((emp) => (
            <tr key={emp.id} className="hover:bg-slate-50">
              <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-600">
                {emp.emp_no}
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 font-medium text-slate-800">
                {emp.name}
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">
                {emp.department ?? "—"}
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">
                {emp.position ?? "—"}
              </td>
              <td className="whitespace-nowrap px-4 py-2.5">
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                  {EMP_TYPE_LABELS[emp.emp_type as EmpType] ?? emp.emp_type}
                </span>
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">{emp.join_date}</td>
              <td className="whitespace-nowrap px-4 py-2.5 text-right text-slate-700">
                {fmt(Number(emp.base_salary))}
              </td>
              <td className="whitespace-nowrap px-4 py-2.5">
                <button
                  onClick={() => onEdit(emp)}
                  className="text-[11px] text-indigo-600 hover:underline"
                >
                  수정
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
