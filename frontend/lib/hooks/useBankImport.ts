import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type BankTx = {
  id: number;
  company_id: number;
  transaction_date: string;
  description: string | null;
  debit: string;
  credit: string;
  ai_account_code: string | null;
  ai_account_name: string | null;
  ai_confidence: string | null;
  confirmed_account_code: string | null;
  is_confirmed: boolean;
  journal_entry_id: number | null;
};

export type UploadResult = {
  batch_id: number;
  total: number;
  auto_classified: number;
  review_required: number;
  unclassified: number;
};

export function useUpload() {
  return useMutation({
    mutationFn: async (vars: {
      companyId: number;
      bankCode: string;
      accountType: string;
      file: File;
    }): Promise<UploadResult> => {
      const fd = new FormData();
      fd.append("company_id", String(vars.companyId));
      fd.append("bank_code", vars.bankCode);
      fd.append("account_type", vars.accountType);
      fd.append("file", vars.file);
      const { data } = await api.post<UploadResult>("/bank-import/upload", fd);
      return data;
    },
  });
}

export function useBatch(batchId: number | null) {
  return useQuery({
    queryKey: ["bank-batch", batchId],
    enabled: batchId !== null,
    queryFn: async (): Promise<BankTx[]> => {
      const { data } = await api.get<BankTx[]>(`/bank-import/${batchId}`);
      return data;
    },
  });
}

export function useConfirm(batchId: number | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { txId: number; accountCode: string }) => {
      await api.patch(`/bank-import/${vars.txId}/confirm`, {
        account_code: vars.accountCode,
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bank-batch", batchId] }),
  });
}

export function useApply(batchId: number | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/bank-import/${batchId}/apply`);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bank-batch", batchId] }),
  });
}
