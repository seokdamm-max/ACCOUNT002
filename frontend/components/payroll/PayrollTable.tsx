"use client";

import { useMemo, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { usePayroll, type PayrollRecord } from "@/lib/hooks/usePayroll";
import { useEmployees, type Employee } from "@/lib/hooks/useEmployees";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import { formatKRW } from "@/lib/format";
import PayslipModal from "@/components/payroll/PayslipModal";

const STATUS_BADGE: Record<string, string> = {
  DRAFT: "bg-gray-50 text-gray-600",
  APPROVED: "bg-blue-50 text-blue-700",
  PAID: "bg-green-50 text-green-700",
};

const won = (v: string) => formatKRW(Number(v));

export default function PayrollTable({
  companyDbId,
  year,
  month,
}: {
  companyDbId: number | null;
  year: number;
  month: number;
}) {
  const { data = [], isLoading } = usePayroll(companyDbId, year, month);
  const { data: employees = [] } = useEmployees(companyDbId ?? undefined);
  const { companyName } = useCurrentCompany();
  const [selected, setSelected] = useState<PayrollRecord | null>(null);

  const empById = useMemo(() => {
    const m = new Map<number, Employee>();
    for (const e of employees) m.set(e.id, e);
    return m;
  }, [employees]);

  const columns = useMemo<ColumnDef<PayrollRecord>[]>(
    () => [
      {
        header: "직원",
        accessorKey: "employee_id",
        cell: (c) => {
          const e = empById.get(c.getValue<number>());
          return e ? `${e.name}${e.emp_no ? ` (${e.emp_no})` : ""}` : c.getValue<number>();
        },
      },
      { header: "총지급액", accessorKey: "gross_pay", cell: (c) => won(c.getValue<string>()) },
      { header: "소득세", accessorKey: "income_tax", cell: (c) => won(c.getValue<string>()) },
      { header: "공제계", accessorKey: "total_deduction", cell: (c) => won(c.getValue<string>()) },
      { header: "실수령액", accessorKey: "net_pay", cell: (c) => won(c.getValue<string>()) },
      {
        header: "상태",
        accessorKey: "status",
        cell: (c) => {
          const s = c.getValue<string>();
          return (
            <span
              className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                STATUS_BADGE[s] ?? "bg-gray-50 text-gray-600"
              }`}
            >
              {s}
            </span>
          );
        },
      },
      {
        id: "payslip",
        header: "명세서",
        cell: (c) => (
          <button
            onClick={() => setSelected(c.row.original)}
            className="rounded-md border border-indigo-300 bg-indigo-50 px-2 py-1 text-[11px] text-indigo-700 hover:bg-indigo-100"
          >
            명세서
          </button>
        ),
      },
    ],
    [empById]
  );

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-4 py-3 text-[13px] font-medium text-slate-700">
        급여 대장 {year}년 {month}월
      </div>
      <table className="w-full text-left">
        <thead>
          <tr className="border-b border-slate-100">
            {table.getFlatHeaders().map((h) => (
              <th
                key={h.id}
                className="px-4 py-2 text-[11px] font-medium uppercase text-slate-400"
              >
                {flexRender(h.column.columnDef.header, h.getContext())}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="px-4 py-10 text-center text-[13px] text-slate-400"
              >
                {companyDbId === null
                  ? "사업체를 선택하세요 (상단)."
                  : isLoading
                  ? "불러오는 중…"
                  : "급여 내역이 없습니다. 상단의 '🧮 급여 계산' 버튼을 눌러 이번 달 급여를 생성하세요."}
              </td>
            </tr>
          ) : (
            table.getRowModel().rows.map((row) => (
              <tr key={row.id} className="border-b border-slate-50 hover:bg-slate-50">
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className="px-4 py-2.5 text-[12px] text-slate-700">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>

      <PayslipModal
        record={selected}
        employee={selected ? empById.get(selected.employee_id) : undefined}
        companyName={companyName}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
