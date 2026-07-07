import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type FundSummary = {
  base?: string;
  by_category: { category: string; out: number; count: number }[];
  by_counterparty: { counterparty: string; out: number }[];
  by_tag: { tag: string; out: number }[];
  monthly: { ym: string; in: number; out: number; net: number }[];
};

export type ForecastUpcoming = {
  date: string;
  name: string;
  direction: "IN" | "OUT";
  amount: number;
  category: string | null;
  counterparty: string | null;
};

export type FundForecast = {
  currency: string;
  current_balance: number;
  monthly_net: number;
  runway_months: number | null;
  upcoming: ForecastUpcoming[];
  projection: { ym: string; balance: number }[];
  fx_rate?: number;
  fx_rate_date?: string | null;
};

export function useFundSummary(
  companyId: number | null,
  start: string,
  end: string,
  currency?: string,
  base?: string
) {
  return useQuery({
    queryKey: ["fund-summary", companyId, start, end, currency ?? "ALL", base ?? ""],
    enabled: companyId != null,
    queryFn: async (): Promise<FundSummary | null> => {
      try {
        const { data } = await api.get<FundSummary>("/fund/analytics/summary", {
          params: { company_id: companyId, start_date: start, end_date: end, currency, base },
        });
        return data;
      } catch {
        return null;
      }
    },
  });
}

export function useFundForecast(
  companyId: number | null,
  currency?: string,
  horizonMonths = 6,
  base?: string
) {
  return useQuery({
    queryKey: ["fund-forecast", companyId, currency ?? "DEFAULT", horizonMonths, base ?? ""],
    enabled: companyId != null,
    queryFn: async (): Promise<FundForecast | null> => {
      try {
        const { data } = await api.get<FundForecast>("/fund/analytics/forecast", {
          params: { company_id: companyId, currency, horizon_months: horizonMonths, base },
        });
        return data;
      } catch {
        return null;
      }
    },
  });
}
