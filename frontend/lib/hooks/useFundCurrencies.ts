import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type FundCurrency = {
  id: number;
  company_id: number | null;
  code: string;
  label: string;
  symbol: string | null;
  decimals: number;
  sort_order: number;
  is_active: boolean;
};

export function useFundCurrencies(companyId?: number | null) {
  return useQuery({
    queryKey: ["fund-currencies", companyId ?? null],
    queryFn: async (): Promise<FundCurrency[]> => {
      try {
        const params: Record<string, unknown> = {};
        if (companyId != null) params.company_id = companyId;
        const { data } = await api.get<FundCurrency[]>("/fund/currencies", { params });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useCreateFundCurrency() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      company_id?: number | null;
      code: string;
      label: string;
      symbol?: string | null;
      decimals?: number;
      sort_order?: number;
    }): Promise<FundCurrency> => {
      const { data } = await api.post<FundCurrency>("/fund/currencies", payload);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["fund-currencies"] }),
  });
}

export function useDeleteFundCurrency() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      await api.delete(`/fund/currencies/${id}`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["fund-currencies"] }),
  });
}
