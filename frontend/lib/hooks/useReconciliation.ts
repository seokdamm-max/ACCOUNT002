import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type ReconPendingItem = {
  transaction_date: string;
  description: string | null;
  debit: string;
  credit: string;
};

export type ReconAccount = {
  account_code: string;
  account_name: string;
  ledger_balance: string;
  actual_balance: string;
  actual_label: string;
  difference: string;
  reconciled: boolean;
  pending_count: number;
  pending_net: string;
};

export type ReconciliationResult = {
  company_id: number;
  company_name: string;
  as_of: string;
  bank: ReconAccount;
  cash: ReconAccount;
  pending_items: ReconPendingItem[];
};

export function useReconciliation(companyId: number | null, asOf: string) {
  return useQuery({
    queryKey: ["reconciliation", companyId, asOf],
    enabled: companyId !== null && !!asOf,
    queryFn: async (): Promise<ReconciliationResult | null> => {
      try {
        const { data } = await api.get<ReconciliationResult>("/reconciliation", {
          params: { company_id: companyId, as_of: asOf },
        });
        return data;
      } catch {
        return null;
      }
    },
  });
}
