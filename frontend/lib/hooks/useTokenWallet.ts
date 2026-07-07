import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type TokenWallet = {
  id: number;
  company_id: number;
  name: string;
  purpose: string | null;
  address: string | null;
  token_symbol: string;
  tier: string | null;
  allocated_amount: string;
  burned_amount: string;
  opening_balance: string;
  lock_policy: string | null;
  monthly_unlock_amount: string | null;
  alloc_date: string | null;
  memo: string | null;
  is_active: boolean;
  created_at: string;
  balance: string;
  in_total: string;
  out_total: string;
};

export type TokenWalletInput = {
  company_id: number;
  name: string;
  purpose?: string | null;
  address?: string | null;
  token_symbol?: string;
  tier?: string | null;
  allocated_amount?: number;
  burned_amount?: number;
  opening_balance?: number;
  lock_policy?: string | null;
  monthly_unlock_amount?: number | null;
  alloc_date?: string | null;
  memo?: string | null;
  is_active?: boolean;
};

export type TokenTransfer = {
  id: number;
  company_id: number;
  token_symbol: string;
  txn_date: string;
  from_wallet_id: number | null;
  to_wallet_id: number | null;
  from_external: string | null;
  to_external: string | null;
  amount: string;
  reason: string;
  tx_hash: string | null;
  memo: string | null;
  created_at: string;
  from_label: string | null;
  to_label: string | null;
};

export type TokenTransferInput = {
  company_id: number;
  token_symbol?: string;
  txn_date: string;
  from_wallet_id?: number | null;
  to_wallet_id?: number | null;
  from_external?: string | null;
  to_external?: string | null;
  amount: number;
  reason: string;
  tx_hash?: string | null;
  memo?: string | null;
};

export function useTokenWallets(companyId?: number | null, includeInactive = false) {
  return useQuery({
    queryKey: ["token-wallets", companyId ?? null, includeInactive],
    enabled: companyId != null,
    queryFn: async (): Promise<TokenWallet[]> => {
      try {
        const { data } = await api.get<TokenWallet[]>("/token-wallets", {
          params: { company_id: companyId, include_inactive: includeInactive },
        });
        return data;
      } catch {
        return [];
      }
    },
  });
}

function invalidateWallets(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ["token-wallets"] });
  qc.invalidateQueries({ queryKey: ["token-transfers"] });
}

export function useCreateTokenWallet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: TokenWalletInput): Promise<TokenWallet> => {
      const { data } = await api.post<TokenWallet>("/token-wallets", payload);
      return data;
    },
    onSuccess: () => invalidateWallets(qc),
  });
}

export function useUpdateTokenWallet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id: number; patch: Partial<TokenWalletInput> }): Promise<TokenWallet> => {
      const { data } = await api.put<TokenWallet>(`/token-wallets/${vars.id}`, vars.patch);
      return data;
    },
    onSuccess: () => invalidateWallets(qc),
  });
}

export function useDeleteTokenWallet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      await api.delete(`/token-wallets/${id}`);
    },
    onSuccess: () => invalidateWallets(qc),
  });
}

export function useTokenTransfers(
  companyId?: number | null,
  opts?: { walletId?: number | null; start?: string; end?: string }
) {
  const { walletId, start, end } = opts ?? {};
  return useQuery({
    queryKey: ["token-transfers", companyId ?? null, walletId ?? null, start ?? "", end ?? ""],
    enabled: companyId != null,
    queryFn: async (): Promise<TokenTransfer[]> => {
      try {
        const params: Record<string, unknown> = { company_id: companyId };
        if (walletId != null) params.wallet_id = walletId;
        if (start) params.start_date = start;
        if (end) params.end_date = end;
        const { data } = await api.get<TokenTransfer[]>("/token-transfers", { params });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useCreateTokenTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: TokenTransferInput): Promise<TokenTransfer> => {
      const { data } = await api.post<TokenTransfer>("/token-transfers", payload);
      return data;
    },
    onSuccess: () => invalidateWallets(qc),
  });
}

export function useUpdateTokenTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id: number; patch: Partial<TokenTransferInput> }): Promise<TokenTransfer> => {
      const { data } = await api.put<TokenTransfer>(`/token-transfers/${vars.id}`, vars.patch);
      return data;
    },
    onSuccess: () => invalidateWallets(qc),
  });
}

export function useDeleteTokenTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      await api.delete(`/token-transfers/${id}`);
    },
    onSuccess: () => invalidateWallets(qc),
  });
}
