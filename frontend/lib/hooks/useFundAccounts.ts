import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type FundAccount = {
  id: number;
  company_id: number;
  name: string;
  bank_name: string | null;
  account_no: string | null;
  currency: string;
  bank_format_id: number | null;
  sort_order: number;
  is_active: boolean;
};

export type AccountBalance = {
  account_id: number | null;
  name: string;
  bank_name: string | null;
  currency: string;
  in_total: string;
  out_total: string;
  balance: string;
};

export type FundAccountInput = {
  company_id: number;
  name: string;
  bank_name?: string | null;
  account_no?: string | null;
  currency?: string;
  bank_format_id?: number | null;
  sort_order?: number;
};

export function useFundAccounts(companyId?: number | null) {
  return useQuery({
    queryKey: ["fund-accounts", companyId ?? null],
    enabled: companyId != null,
    queryFn: async (): Promise<FundAccount[]> => {
      try {
        const { data } = await api.get<FundAccount[]>("/fund/accounts", {
          params: { company_id: companyId },
        });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useAccountBalances(companyId?: number | null) {
  return useQuery({
    queryKey: ["fund-account-balance", companyId ?? null],
    enabled: companyId != null,
    queryFn: async (): Promise<AccountBalance[]> => {
      try {
        const { data } = await api.get<AccountBalance[]>("/fund/accounts/balance", {
          params: { company_id: companyId },
        });
        return data;
      } catch {
        return [];
      }
    },
  });
}

function invalidate(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ["fund-accounts"] });
  qc.invalidateQueries({ queryKey: ["fund-account-balance"] });
}

export function useCreateFundAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: FundAccountInput): Promise<FundAccount> => {
      const { data } = await api.post<FundAccount>("/fund/accounts", payload);
      return data;
    },
    onSuccess: () => invalidate(qc),
  });
}

export function useUpdateFundAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id: number; patch: Partial<FundAccountInput> & { is_active?: boolean } }) => {
      const { data } = await api.put<FundAccount>(`/fund/accounts/${vars.id}`, vars.patch);
      return data;
    },
    onSuccess: () => invalidate(qc),
  });
}

export function useDeleteFundAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      await api.delete(`/fund/accounts/${id}`);
    },
    onSuccess: () => invalidate(qc),
  });
}
