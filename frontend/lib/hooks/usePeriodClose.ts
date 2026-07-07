import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type PeriodClose = {
  id: number;
  company_id: number;
  year: number;
  month: number;
  is_closed: boolean;
  closed_by: number | null;
  memo: string | null;
  created_at: string;
};

export function usePeriodCloses(companyId: number | null, year: number) {
  return useQuery({
    queryKey: ["period-close", companyId, year],
    enabled: companyId !== null,
    queryFn: async (): Promise<PeriodClose[]> => {
      try {
        const { data } = await api.get<PeriodClose[]>("/period-close", {
          params: { company_id: companyId, year },
        });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useClosePeriod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { company_id: number; year: number; month: number; memo?: string }) => {
      const { data } = await api.post<PeriodClose>("/period-close", vars);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["period-close"] }),
  });
}

export function useReopenPeriod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { company_id: number; year: number; month: number }) => {
      const { data } = await api.post<PeriodClose>("/period-close/reopen", vars);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["period-close"] }),
  });
}
