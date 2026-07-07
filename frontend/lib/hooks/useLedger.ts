import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type AccountType = "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";

export type Account = {
  id: number;
  company_id: number | null;
  account_code: string;
  account_name: string;
  account_type: string;
  parent_code: string | null;
  is_active: boolean;
};

export type JournalLine = {
  id?: number;
  line_no?: number;
  account_code: string;
  account_name: string;
  debit: number | string;
  credit: number | string;
  description?: string | null;
};

export type JournalEntry = {
  id: number;
  company_id: number;
  entry_no: string;
  entry_date: string;
  description: string | null;
  entry_type: string | null;
  source_type: string | null;
  status: string;
  created_at: string;
  lines: JournalLine[];
};

export type LedgerRow = {
  entry_id: number;
  entry_no: string;
  entry_date: string;
  description: string | null;
  debit: string;
  credit: string;
  balance: string;
};

export type TrialBalanceRow = {
  account_code: string;
  account_name: string;
  account_type: string | null;
  debit: string;
  credit: string;
  balance: string;
};

export const ACCOUNT_TYPE_LABEL: Record<string, string> = {
  ASSET: "자산",
  LIABILITY: "부채",
  EQUITY: "자본",
  REVENUE: "수익",
  EXPENSE: "비용",
};

export function useAccounts(companyId?: number | null) {
  return useQuery({
    queryKey: ["accounts", companyId ?? null],
    enabled: companyId != null,
    queryFn: async (): Promise<Account[]> => {
      try {
        const { data } = await api.get<Account[]>("/journal/accounts", {
          params: { company_id: companyId },
        });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useCreateAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      company_id: number;
      account_code: string;
      account_name: string;
      account_type: AccountType;
      parent_code?: string;
    }): Promise<Account> => {
      const { data } = await api.post<Account>("/journal/accounts", payload);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["accounts"] }),
  });
}

export function useJournalEntries(
  companyId?: number | null,
  opts?: { start?: string; end?: string; status?: string }
) {
  const { start, end, status } = opts ?? {};
  return useQuery({
    queryKey: ["journal-entries", companyId ?? null, start ?? "", end ?? "", status ?? ""],
    enabled: companyId != null,
    queryFn: async (): Promise<JournalEntry[]> => {
      try {
        const params: Record<string, unknown> = { company_id: companyId };
        if (start) params.start = start;
        if (end) params.end = end;
        if (status) params.status_filter = status;
        const { data } = await api.get<JournalEntry[]>("/journal/entries", { params });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useCreateJournal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      company_id: number;
      entry_date: string;
      description?: string;
      lines: { account_code: string; account_name: string; debit: number; credit: number }[];
    }): Promise<JournalEntry> => {
      const { data } = await api.post<JournalEntry>("/journal/entries", payload);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["journal-entries"] });
      qc.invalidateQueries({ queryKey: ["trial-balance"] });
      qc.invalidateQueries({ queryKey: ["general-ledger"] });
    },
  });
}

export function usePostJournal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      await api.post(`/journal/entries/${id}/post`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["journal-entries"] }),
  });
}

export function useDeleteJournal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      await api.delete(`/journal/entries/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["journal-entries"] });
      qc.invalidateQueries({ queryKey: ["trial-balance"] });
    },
  });
}

export function useGeneralLedger(
  companyId?: number | null,
  accountCode?: string,
  opts?: { start?: string; end?: string }
) {
  const { start, end } = opts ?? {};
  return useQuery({
    queryKey: ["general-ledger", companyId ?? null, accountCode ?? "", start ?? "", end ?? ""],
    enabled: companyId != null && !!accountCode,
    queryFn: async (): Promise<LedgerRow[]> => {
      try {
        const params: Record<string, unknown> = { company_id: companyId, account_code: accountCode };
        if (start) params.start = start;
        if (end) params.end = end;
        const { data } = await api.get<LedgerRow[]>("/journal/general-ledger", { params });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useTrialBalance(companyId?: number | null, asOf?: string) {
  return useQuery({
    queryKey: ["trial-balance", companyId ?? null, asOf ?? ""],
    enabled: companyId != null,
    queryFn: async (): Promise<TrialBalanceRow[]> => {
      try {
        const params: Record<string, unknown> = { company_id: companyId };
        if (asOf) params.as_of = asOf;
        const { data } = await api.get<TrialBalanceRow[]>("/journal/trial-balance", { params });
        return data;
      } catch {
        return [];
      }
    },
  });
}
