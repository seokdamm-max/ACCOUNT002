import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type EmpType = "FULL_TIME" | "PART_TIME" | "CONTRACT";

export type Employee = {
  id: number;
  company_id: number;
  emp_no: string;
  name: string;
  department: string | null;
  position: string | null;
  emp_type: EmpType;
  join_date: string;
  resign_date: string | null;
  base_salary: number;
  meal_allowance: number;
  transport_allowance: number;
  other_allowance: number;
  national_pension: boolean;
  health_insurance: boolean;
  employment_ins: boolean;
  accident_ins: boolean;
  bank_code: string | null;
  tax_exempt_yn: boolean;
  dependents: number;
  is_active: boolean;
  created_at: string;
};

export type EmployeeCreate = {
  company_id: number;
  emp_no?: string; // 미지정 시 서버가 자동 할당(업체코드+순번)
  name: string;
  department?: string;
  position?: string;
  emp_type: EmpType;
  join_date: string;
  base_salary: number;
  meal_allowance?: number;
  transport_allowance?: number;
  other_allowance?: number;
  national_pension?: boolean;
  health_insurance?: boolean;
  employment_ins?: boolean;
  accident_ins?: boolean;
  tax_exempt_yn?: boolean;
  dependents?: number;
};

export type EmployeeUpdate = Partial<Omit<EmployeeCreate, "company_id" | "emp_no">> & {
  resign_date?: string | null;
  is_active?: boolean;
};

export type InsuranceReportLine = {
  employee_id: number;
  emp_no: string;
  name: string;
  department: string | null;
  position: string | null;
  emp_type: EmpType;
  report_type: "ACQUISITION" | "LOSS";
  report_date: string;
  monthly_salary: string;
  resident_reg_no: string | null;
  national_pension: boolean;
  health_insurance: boolean;
  employment_ins: boolean;
  accident_ins: boolean;
};

export type InsuranceReport = {
  company_id: number;
  company_name: string;
  biz_reg_no: string | null;
  start_date: string;
  end_date: string;
  acquisitions: InsuranceReportLine[];
  losses: InsuranceReportLine[];
};

/** 4대보험 취득(입사)/상실(퇴사) 신고 대상 — 기간 내. */
export function useInsuranceReport(
  companyId: number | null,
  start: string,
  end: string
) {
  return useQuery({
    queryKey: ["insurance-report", companyId, start, end],
    enabled: companyId !== null && !!start && !!end,
    queryFn: async (): Promise<InsuranceReport | null> => {
      try {
        const { data } = await api.get<InsuranceReport>("/employees/insurance-report", {
          params: { company_id: companyId, start_date: start, end_date: end },
        });
        return data;
      } catch {
        return null;
      }
    },
  });
}

export type SeveranceLine = {
  employee_id: number;
  emp_no: string;
  name: string;
  department: string | null;
  join_date: string;
  reference_date: string;
  tenure_days: number;
  tenure_years: number;
  avg_monthly_wage: string;
  wage_source: "PAYROLL_3M" | "EMPLOYEE_BASE" | string;
  severance_estimate: string;
  eligible: boolean;
};

export type SeveranceReport = {
  company_id: number;
  company_name: string;
  as_of: string;
  lines: SeveranceLine[];
  total_estimate: string;
};

/** 재직 직원 퇴직급여 추계. */
export function useSeverance(companyId: number | null, asOf?: string) {
  return useQuery({
    queryKey: ["severance", companyId, asOf ?? ""],
    enabled: companyId !== null,
    queryFn: async (): Promise<SeveranceReport | null> => {
      try {
        const params: Record<string, unknown> = { company_id: companyId };
        if (asOf) params.as_of = asOf;
        const { data } = await api.get<SeveranceReport>("/employees/severance", { params });
        return data;
      } catch {
        return null;
      }
    },
  });
}

export function useEmployees(companyId?: number, isActive?: boolean) {
  return useQuery({
    queryKey: ["employees", companyId, isActive],
    queryFn: async (): Promise<Employee[]> => {
      try {
        const params: Record<string, unknown> = {};
        if (companyId !== undefined) params.company_id = companyId;
        if (isActive !== undefined) params.is_active = isActive;
        const { data } = await api.get<Employee[]>("/employees", { params });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useCreateEmployee() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: EmployeeCreate): Promise<Employee> => {
      const { data } = await api.post<Employee>("/employees", payload);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["employees"] }),
  });
}

export function useUpdateEmployee() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: number;
      payload: EmployeeUpdate;
    }): Promise<Employee> => {
      const { data } = await api.put<Employee>(`/employees/${id}`, payload);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["employees"] }),
  });
}
