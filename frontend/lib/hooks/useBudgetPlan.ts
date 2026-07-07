import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type BudgetLine = {
  id: number;
  plan_id: number;
  kind: "INCOME" | "EXPENSE";
  category: string | null; // 분류
  item: string | null; // 항목
  content: string | null; // 내용
  memo: string | null; // 메모
  amounts: number[];
  sort_order: number;
};

export type BudgetPlan = {
  id: number;
  company_id: number;
  name: string;
  currency: string;
  fx_rate: string | null;
  carryover: string;
  periods: string[];
  category_order: string[];
  sort_order: number;
  lines: BudgetLine[];
};

export type ActualsPlan = BudgetPlan & { readonly: true; actual_through: string | null };

/** 자금일보 실거래를 대분류×월로 집계한 읽기전용 '실적' 운용안. */
export function useActualsPlan(companyId: number | null, currency: string) {
  return useQuery({
    queryKey: ["budget-actuals", companyId, currency],
    enabled: companyId != null,
    queryFn: async (): Promise<ActualsPlan | null> => {
      try {
        const { data } = await api.get<ActualsPlan>("/fund-plan/actuals", {
          params: { company_id: companyId, currency },
        });
        return data;
      } catch {
        return null;
      }
    },
  });
}

export function useBudgetPlans(companyId: number | null) {
  return useQuery({
    queryKey: ["budget-plans", companyId],
    enabled: companyId != null,
    queryFn: async (): Promise<BudgetPlan[]> => {
      try {
        const { data } = await api.get<BudgetPlan[]>("/fund-plan", { params: { company_id: companyId } });
        return data;
      } catch {
        return [];
      }
    },
  });
}

const inval = (qc: ReturnType<typeof useQueryClient>) => qc.invalidateQueries({ queryKey: ["budget-plans"] });

export function useImportBudget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { companyId: number; file: File }): Promise<{ plans: number }> => {
      const fd = new FormData();
      fd.append("company_id", String(vars.companyId));
      fd.append("file", vars.file);
      const { data } = await api.post("/fund-plan/import", fd);
      return data;
    },
    onSuccess: () => inval(qc),
  });
}

export function useCreatePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: {
      company_id: number;
      name: string;
      currency?: string;
      fx_rate?: number | null;
      carryover?: number;
      periods: string[];
    }): Promise<BudgetPlan> => {
      const { data } = await api.post<BudgetPlan>("/fund-plan", vars);
      return data;
    },
    onSuccess: () => inval(qc),
  });
}

export function useUpdatePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id: number; patch: Partial<{ name: string; currency: string; carryover: number; fx_rate: number | null; category_order: string[] }> }): Promise<BudgetPlan> => {
      const { data } = await api.put<BudgetPlan>(`/fund-plan/${vars.id}`, vars.patch);
      return data;
    },
    onSuccess: () => inval(qc),
  });
}

export function useDeletePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => { await api.delete(`/fund-plan/${id}`); },
    onSuccess: () => inval(qc),
  });
}

export function useCreateLine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { planId: number; line: Partial<BudgetLine> }): Promise<BudgetLine> => {
      const { data } = await api.post<BudgetLine>(`/fund-plan/${vars.planId}/lines`, vars.line);
      return data;
    },
    onSuccess: () => inval(qc),
  });
}

export function useUpdateLine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id: number; patch: Partial<BudgetLine> }): Promise<BudgetLine> => {
      const { data } = await api.put<BudgetLine>(`/fund-plan/lines/${vars.id}`, vars.patch);
      return data;
    },
    onSuccess: () => inval(qc),
  });
}

export function useDeleteLine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => { await api.delete(`/fund-plan/lines/${id}`); },
    onSuccess: () => inval(qc),
  });
}
