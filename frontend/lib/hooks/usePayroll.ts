import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type PayrollCalcSummary = {
  calculated: number;
  updated: number;
  skipped: number;
};

/** 직원 기본급 기준으로 해당 월 급여를 계산(세금·4대보험 산출) → payroll_records 생성/갱신. */
export function useCalculatePayroll() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: {
      company_id: number;
      year: number;
      month: number;
    }): Promise<PayrollCalcSummary> => {
      const { data } = await api.post<PayrollCalcSummary>("/payroll/calculate", vars);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["payroll"] }),
  });
}

export type PayrollRecord = {
  id: number;
  company_id: number;
  employee_id: number;
  pay_year: number;
  pay_month: number;
  // 지급 항목
  base_salary: string;
  meal_allowance: string;
  transport_allowance: string;
  other_allowance: string;
  overtime_pay: string;
  bonus: string;
  gross_pay: string;
  // 공제 항목
  income_tax: string;
  local_income_tax: string;
  national_pension_ee: string;
  health_insurance_ee: string;
  ltc_insurance_ee: string;
  employment_ins_ee: string;
  total_deduction: string;
  net_pay: string;
  status: string;
  is_manual?: boolean;
  paid_date?: string | null;
};

export type SimpleTaxStatus = {
  loaded: boolean;
  version?: string;
  row_count?: number;
  uploaded_at?: string;
};

/** 간이세액표 적재 상태. */
export function useSimpleTaxStatus() {
  return useQuery({
    queryKey: ["simple-tax-status"],
    queryFn: async (): Promise<SimpleTaxStatus> => {
      try {
        const { data } = await api.get<SimpleTaxStatus>("/payroll/simple-tax-table");
        return data;
      } catch {
        return { loaded: false };
      }
    },
  });
}

/** 간이세액표 xlsx 업로드(교체 적재). */
export function useUploadSimpleTax() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File): Promise<{ loaded: boolean; version: string; row_count: number }> => {
      const fd = new FormData();
      fd.append("file", file);
      const { data } = await api.post("/payroll/simple-tax-table", fd);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["simple-tax-status"] }),
  });
}

/** 급여명세서 수동 수정 — 지급·공제 항목 보정(합계는 서버에서 재계산). */
export function useUpdatePayroll() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: {
      id: number;
      patch: Record<string, number>;
    }): Promise<PayrollRecord> => {
      const { data } = await api.put<PayrollRecord>(`/payroll/${vars.id}`, vars.patch);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["payroll"] }),
  });
}

export type WithholdingItem = {
  person_id: number;
  name: string;
  code: string | null;
  gross: string;
  income_tax: string;
  local_income_tax: string;
  total: string;
};

export type WithholdingFilingSheet = {
  company_id: number;
  company_name: string;
  biz_reg_no: string | null;
  year: number;
  month: number;
  due_date: string;
  earned_count: number;
  earned_gross: string;
  earned_income_tax: string;
  earned_local_tax: string;
  earned_items: WithholdingItem[];
  business_count: number;
  business_gross: string;
  business_income_tax: string;
  business_local_tax: string;
  business_items: WithholdingItem[];
  total_income_tax: string;
  total_local_tax: string;
  grand_total: string;
};

/** 원천세 신고서 + 지급명세서(근로소득 + 사업소득). */
export function useWithholdingFiling(companyDbId: number | null, year: number, month: number) {
  return useQuery({
    queryKey: ["withholding-filing", companyDbId, year, month],
    enabled: companyDbId !== null,
    queryFn: async (): Promise<WithholdingFilingSheet | null> => {
      try {
        const { data } = await api.get<WithholdingFilingSheet>("/payroll/filing-sheet", {
          params: { company_id: companyDbId, year, month },
        });
        return data;
      } catch {
        return null;
      }
    },
  });
}

export type YearEndLine = {
  employee_id: number;
  emp_no: string;
  name: string;
  dependents: number;
  gross_annual: string;
  earned_income_deduction: string;
  personal_deduction: string;
  extra_income_deduction: string;
  tax_base: string;
  computed_tax: string;
  earned_tax_credit: string;
  extra_tax_credit: string;
  decided_tax: string;
  prepaid_tax: string;
  balance: string;
  is_refund: boolean;
};

export type YearEndReport = {
  company_id: number;
  company_name: string;
  year: number;
  lines: YearEndLine[];
  total_decided: string;
  total_prepaid: string;
  total_balance: string;
};

/** 연말정산 간이 추계(근로소득). */
export function useYearEnd(companyDbId: number | null, year: number) {
  return useQuery({
    queryKey: ["year-end", companyDbId, year],
    enabled: companyDbId !== null,
    queryFn: async (): Promise<YearEndReport | null> => {
      try {
        const { data } = await api.get<YearEndReport>("/payroll/year-end", {
          params: { company_id: companyDbId, year },
        });
        return data;
      } catch {
        return null;
      }
    },
  });
}

/** 단일 직원 연말정산 재계산(추가 공제 보정). */
export async function fetchYearEndOne(
  companyDbId: number,
  year: number,
  employeeId: number,
  extraIncomeDeduction: number,
  extraTaxCredit: number
): Promise<YearEndLine | null> {
  const { data } = await api.get<YearEndReport>("/payroll/year-end", {
    params: {
      company_id: companyDbId,
      year,
      employee_id: employeeId,
      extra_income_deduction: extraIncomeDeduction,
      extra_tax_credit: extraTaxCredit,
    },
  });
  return data.lines[0] ?? null;
}

/** 급여 목록 조회. 토큰 없거나 회사 미선택('all')이면 빈 배열로 graceful. */
export function usePayroll(companyDbId: number | null, year: number, month: number) {
  return useQuery({
    queryKey: ["payroll", companyDbId, year, month],
    enabled: companyDbId !== null,
    queryFn: async (): Promise<PayrollRecord[]> => {
      try {
        const { data } = await api.get<PayrollRecord[]>("/payroll", {
          params: { company_id: companyDbId, year, month },
        });
        return data;
      } catch {
        // 401(미인증) 등은 빈 상태로 흡수
        return [];
      }
    },
  });
}
