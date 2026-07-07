import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type AdvisorAlert = {
  level: "CRITICAL" | "WARNING" | "INFO" | string;
  title: string;
  detail: string | null;
};

export type AdvisorMetrics = {
  revenue: number;
  expense: number;
  net_income: number;
  operating_cash: number;
  net_change_in_cash: number;
  fund_krw_balance: number;
  vat_payable: number;
  unissued_count: number;
  unissued_overdue: number;
};

export type AdvisorResult = {
  company_id: number;
  company_name: string;
  year: number;
  month: number | null;
  ai_status: "AI" | "RULE_BASED" | string;
  summary: string;
  metrics: AdvisorMetrics;
  alerts: AdvisorAlert[];
  recommendations: string[];
};

export function useAdvisor(
  companyId: number | null,
  year: number,
  month: number | undefined,
  enabled: boolean
) {
  return useQuery({
    queryKey: ["advisor", companyId, year, month ?? null],
    enabled: enabled && companyId !== null,
    queryFn: async (): Promise<AdvisorResult> => {
      const params: Record<string, unknown> = { company_id: companyId, year };
      if (month !== undefined) params.month = month;
      const { data } = await api.get<AdvisorResult>("/advisor", { params });
      return data;
    },
  });
}
