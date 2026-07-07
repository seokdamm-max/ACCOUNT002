import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type TaxInvoice = {
  id: number;
  company_id: number;
  invoice_no: string | null;
  invoice_type: string;
  trade_type: string;
  issue_date: string;
  supply_amount: string;
  tax_amount: string;
  total_amount: string;
  counterpart_name: string | null;
  status: string;
};

export type Unissued = {
  id: number;
  issue_date: string;
  counterpart_name: string | null;
  total_amount: string;
  deadline: string;
  days_left: number;
  overdue: boolean;
  imminent: boolean;
};

export function useInvoices(companyDbId: number | null, year: number) {
  return useQuery({
    queryKey: ["tax-invoices", companyDbId, year],
    enabled: companyDbId !== null,
    queryFn: async (): Promise<TaxInvoice[]> => {
      try {
        const { data } = await api.get<TaxInvoice[]>("/tax-invoices", {
          params: { company_id: companyDbId, year },
        });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useUnissued(companyDbId: number | null) {
  return useQuery({
    queryKey: ["tax-unissued", companyDbId],
    enabled: companyDbId !== null,
    queryFn: async (): Promise<Unissued[]> => {
      try {
        const { data } = await api.get<Unissued[]>("/tax-invoices/unissued", {
          params: { company_id: companyDbId },
        });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useCreateInvoice(companyDbId: number | null, year: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      const { data } = await api.post("/tax-invoices", body);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tax-invoices", companyDbId, year] });
      qc.invalidateQueries({ queryKey: ["tax-unissued", companyDbId] });
    },
  });
}

export function useDeleteInvoice(companyDbId: number | null, year: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/tax-invoices/${id}`);
    },
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["tax-invoices", companyDbId, year] }),
  });
}
