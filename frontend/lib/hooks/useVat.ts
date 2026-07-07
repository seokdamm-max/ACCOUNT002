import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type VatSide = {
  taxable_supply: string; // 과세 공급가액
  taxable_vat: string; // 과세분 세액
  zero_supply: string; // 영세율 공급가액
  exempt_supply: string; // 면세 공급가액
  total_supply: string; // 공급가액 합계
  total_vat: string; // 세액 합계
  count: number;
};

export type SimplifiedEstimate = {
  value_added_rate: string;
  supply_with_vat: string;
  input_deduction: string;
  estimated: string;
};

export type VatSummary = {
  company_id: number;
  company_name: string;
  vat_type: "GENERAL" | "SIMPLIFIED" | "EXEMPT" | string;
  biz_type: string | null;
  start_date: string;
  end_date: string;
  sales: VatSide;
  purchase: VatSide;
  output_vat: string; // 매출세액
  input_vat: string; // 매입세액
  payable: string; // 납부(환급)세액
  simplified: SimplifiedEstimate | null;
};

export function useVatSummary(
  companyDbId: number | null,
  start: string,
  end: string,
  valueAddedRate?: number
) {
  return useQuery({
    queryKey: ["vat-summary", companyDbId, start, end, valueAddedRate ?? null],
    enabled: companyDbId !== null && !!start && !!end,
    queryFn: async (): Promise<VatSummary | null> => {
      try {
        const params: Record<string, unknown> = {
          company_id: companyDbId,
          start_date: start,
          end_date: end,
        };
        if (valueAddedRate != null) params.value_added_rate = valueAddedRate;
        const { data } = await api.get<VatSummary>("/tax-invoices/vat-summary", { params });
        return data;
      } catch {
        return null;
      }
    },
  });
}
