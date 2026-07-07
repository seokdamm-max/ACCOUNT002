import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type ReportLine = {
  account_code: string;
  account_name: string;
  amount: number;
};

export type IncomeStatementData = {
  company_id: number;
  year: number;
  month: number | null;
  revenue_total: number;
  expense_total: number;
  net_income: number;
  revenue_lines: ReportLine[];
  expense_lines: ReportLine[];
};

export type BalanceSheetData = {
  company_id: number;
  as_of: string;
  assets_total: number;
  liabilities_total: number;
  equity_total: number;
  net_income: number;
  balanced: boolean;
  asset_lines: ReportLine[];
  liability_lines: ReportLine[];
  equity_lines: ReportLine[];
};

export type ConsolidatedData = {
  year: number;
  month: number | null;
  company_count: number;
  revenue_total: number;
  expense_total: number;
  net_income: number;
  per_company: Array<{
    company_id: number;
    company_name: string;
    revenue_total: number;
    expense_total: number;
    net_income: number;
  }>;
};

export type CashFlowActivity = {
  inflow: number;
  outflow: number;
  net: number;
  lines: ReportLine[];
};

export type CashFlowData = {
  company_id: number;
  year: number;
  month: number | null;
  operating: CashFlowActivity;
  investing: CashFlowActivity;
  financing: CashFlowActivity;
  net_change_in_cash: number;
  beginning_cash: number;
  ending_cash: number;
};

export function useCashFlow(companyId: number, year: number, month?: number) {
  return useQuery({
    queryKey: ["cash-flow", companyId, year, month],
    enabled: companyId > 0,
    queryFn: async (): Promise<CashFlowData | null> => {
      try {
        const params: Record<string, unknown> = { company_id: companyId, year };
        if (month !== undefined) params.month = month;
        const { data } = await api.get<CashFlowData>("/reports/cash-flow", { params });
        return data;
      } catch {
        return null;
      }
    },
  });
}

export function useIncomeStatement(companyId: number, year: number, month?: number) {
  return useQuery({
    queryKey: ["income-statement", companyId, year, month],
    enabled: companyId > 0,
    queryFn: async (): Promise<IncomeStatementData | null> => {
      try {
        const params: Record<string, unknown> = { company_id: companyId, year };
        if (month !== undefined) params.month = month;
        const { data } = await api.get<IncomeStatementData>("/reports/income-statement", {
          params,
        });
        return data;
      } catch {
        return null;
      }
    },
  });
}

export function useBalanceSheet(companyId: number, asOf?: string) {
  return useQuery({
    queryKey: ["balance-sheet", companyId, asOf],
    enabled: companyId > 0,
    queryFn: async (): Promise<BalanceSheetData | null> => {
      try {
        const params: Record<string, unknown> = { company_id: companyId };
        if (asOf) params.as_of = asOf;
        const { data } = await api.get<BalanceSheetData>("/reports/balance-sheet", { params });
        return data;
      } catch {
        return null;
      }
    },
  });
}

export function useConsolidated(year: number, month?: number) {
  return useQuery({
    queryKey: ["consolidated", year, month],
    queryFn: async (): Promise<ConsolidatedData | null> => {
      try {
        const params: Record<string, unknown> = { year };
        if (month !== undefined) params.month = month;
        const { data } = await api.get<ConsolidatedData>("/reports/consolidated", { params });
        return data;
      } catch {
        return null;
      }
    },
  });
}
