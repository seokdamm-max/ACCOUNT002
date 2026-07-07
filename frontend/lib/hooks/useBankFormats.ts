import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type BankFormat = {
  id: number;
  company_id: number | null;
  bank_name: string;
  default_currency: "KRW" | "USD" | "USDT";
  header_keyword: string | null;
  col_date: string | null;
  col_in: string | null;
  col_out: string | null;
  col_amount: string | null;
  col_direction: string | null;
  col_counterparty: string | null;
  col_memo: string | null;
  col_currency: string | null;
  is_active: boolean;
  created_at: string;
};

export type BankFormatInput = Omit<BankFormat, "id" | "company_id" | "is_active" | "created_at"> & {
  company_id?: number | null;
};

export function useBankFormats() {
  return useQuery({
    queryKey: ["bank-formats"],
    queryFn: async (): Promise<BankFormat[]> => {
      try {
        const { data } = await api.get<BankFormat[]>("/bank-formats");
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useCreateBankFormat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: BankFormatInput): Promise<BankFormat> => {
      const { data } = await api.post<BankFormat>("/bank-formats", payload);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bank-formats"] }),
  });
}

export function useUpdateBankFormat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id: number; patch: Partial<BankFormatInput> & { is_active?: boolean } }): Promise<BankFormat> => {
      const { data } = await api.put<BankFormat>(`/bank-formats/${vars.id}`, vars.patch);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bank-formats"] }),
  });
}

export function useDeleteBankFormat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      await api.delete(`/bank-formats/${id}`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bank-formats"] }),
  });
}
