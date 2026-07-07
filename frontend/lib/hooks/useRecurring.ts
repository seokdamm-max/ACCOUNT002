import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type Period = "MONTHLY" | "WEEKLY" | "YEARLY";

export type RecurringRule = {
  id: number;
  company_id: number;
  name: string;
  direction: "IN" | "OUT";
  currency: string;
  amount: string;
  category: string | null;
  counterparty: string | null;
  period: Period;
  anchor_day: number | null;
  weekday: number | null;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
};

export type RecurringCreate = {
  company_id: number;
  name: string;
  direction: "IN" | "OUT";
  currency: string;
  amount: number;
  category?: string | null;
  counterparty?: string | null;
  period: Period;
  anchor_day?: number | null;
  weekday?: number | null;
  start_date: string;
  end_date?: string | null;
  source_txn_id?: number | null;
};

export type RecurringSuggestion = {
  name: string;
  direction: "IN" | "OUT";
  currency: string;
  amount: number;
  category: string | null;
  counterparty: string | null;
  period: Period;
  anchor_day: number | null;
  start_date: string;
  occurrences: number;
  months: number;
  avg_amount: number;
};

/** 반복 지출 자동 감지(정기결제 등록 후보). */
export function useRecurringSuggestions(companyId: number | null) {
  return useQuery({
    queryKey: ["recurring-suggestions", companyId],
    enabled: companyId != null,
    queryFn: async (): Promise<RecurringSuggestion[]> => {
      try {
        const { data } = await api.get<RecurringSuggestion[]>("/fund/recurring/suggestions", {
          params: { company_id: companyId },
        });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useRecurring(companyId: number | null) {
  return useQuery({
    queryKey: ["recurring", companyId],
    enabled: companyId != null,
    queryFn: async (): Promise<RecurringRule[]> => {
      try {
        const { data } = await api.get<RecurringRule[]>("/fund/recurring", {
          params: { company_id: companyId },
        });
        return data;
      } catch {
        return [];
      }
    },
  });
}

const inval = (qc: ReturnType<typeof useQueryClient>) => {
  qc.invalidateQueries({ queryKey: ["recurring"] });
  qc.invalidateQueries({ queryKey: ["recurring-suggestions"] });
  qc.invalidateQueries({ queryKey: ["fund-forecast"] });
};

export function useCreateRecurring() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: RecurringCreate): Promise<RecurringRule> => {
      const { data } = await api.post<RecurringRule>("/fund/recurring", payload);
      return data;
    },
    onSuccess: () => inval(qc),
  });
}

export function useUpdateRecurring() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id: number; patch: Partial<RecurringCreate> & { is_active?: boolean } }): Promise<RecurringRule> => {
      const { data } = await api.put<RecurringRule>(`/fund/recurring/${vars.id}`, vars.patch);
      return data;
    },
    onSuccess: () => inval(qc),
  });
}

export function useDeleteRecurring() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      await api.delete(`/fund/recurring/${id}`);
    },
    onSuccess: () => inval(qc),
  });
}
