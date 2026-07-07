import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type SalesType = "CARD" | "CASH_RECEIPT";

export type SalesReceipt = {
  id: number;
  company_id: number;
  sale_date: string;
  sale_type: SalesType | string;
  card_issuer: string | null;
  counterparty: string | null;
  approval_no: string | null;
  supply_amount: string;
  vat_amount: string;
  total_amount: string;
  memo: string | null;
  created_at: string;
};

export type SalesSide = { count: number; supply: string; vat: string; total: string };

export type SalesSummary = {
  company_id: number;
  company_name: string;
  start_date: string;
  end_date: string;
  card: SalesSide;
  cash: SalesSide;
  total_supply: string;
  total_vat: string;
  total_amount: string;
};

export function useSalesReceipts(
  companyId: number | null,
  opts?: { start?: string; end?: string; type?: SalesType }
) {
  const { start, end, type } = opts ?? {};
  return useQuery({
    queryKey: ["sales-receipts", companyId, start ?? "", end ?? "", type ?? "ALL"],
    enabled: companyId !== null,
    queryFn: async (): Promise<SalesReceipt[]> => {
      try {
        const params: Record<string, unknown> = { company_id: companyId };
        if (start) params.start_date = start;
        if (end) params.end_date = end;
        if (type) params.sale_type = type;
        const { data } = await api.get<SalesReceipt[]>("/sales-receipts", { params });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useSalesSummary(companyId: number | null, start: string, end: string) {
  return useQuery({
    queryKey: ["sales-summary", companyId, start, end],
    enabled: companyId !== null && !!start && !!end,
    queryFn: async (): Promise<SalesSummary | null> => {
      try {
        const { data } = await api.get<SalesSummary>("/sales-receipts/summary", {
          params: { company_id: companyId, start_date: start, end_date: end },
        });
        return data;
      } catch {
        return null;
      }
    },
  });
}

export function useImportSales() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { companyId: number; file: File; defaultType: SalesType }): Promise<{ created: number; skipped: number }> => {
      const fd = new FormData();
      fd.append("company_id", String(vars.companyId));
      fd.append("default_type", vars.defaultType);
      fd.append("file", vars.file);
      const { data } = await api.post("/sales-receipts/import", fd);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sales-receipts"] });
      qc.invalidateQueries({ queryKey: ["sales-summary"] });
    },
  });
}

export function useDeleteSales() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      await api.delete(`/sales-receipts/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sales-receipts"] });
      qc.invalidateQueries({ queryKey: ["sales-summary"] });
    },
  });
}
