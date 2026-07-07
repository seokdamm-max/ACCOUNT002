import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type Consolidated = {
  year: number;
  company_count: number;
  revenue_total: number;
  expense_total: number;
  net_income: number;
  per_company: { company_id: number; net_income: number }[];
};

export type Alert = {
  id: number;
  company_id: number | null;
  schedule_type: string;
  due_date: string;
  days_left: number;
  alert_level: string;
  notes: string | null;
};

export type Schedule = {
  id: number;
  company_id: number | null;
  schedule_type: string;
  due_date: string;
  status: string;
};

export type Company = {
  id: number;
  code: string;
  name: string;
  biz_type: string;
  is_active: boolean;
};

const safe = async <T,>(fn: () => Promise<{ data: T }>, fallback: T): Promise<T> => {
  try {
    return (await fn()).data;
  } catch {
    return fallback;
  }
};

export function useConsolidated(year: number) {
  return useQuery({
    queryKey: ["dash-consolidated", year],
    queryFn: () =>
      safe<Consolidated>(
        () => api.get("/reports/consolidated", { params: { year } }),
        {
          year,
          company_count: 0,
          revenue_total: 0,
          expense_total: 0,
          net_income: 0,
          per_company: [],
        }
      ),
  });
}

export function useAlerts(companyId?: number | null) {
  return useQuery({
    queryKey: ["dash-alerts", companyId ?? null],
    enabled: companyId != null,
    queryFn: () =>
      safe<Alert[]>(
        () => api.get("/tax-schedules/alerts", { params: { company_id: companyId } }),
        []
      ),
  });
}

export function useSchedules(year: number, companyId?: number | null) {
  return useQuery({
    queryKey: ["dash-schedules", year, companyId ?? null],
    enabled: companyId != null,
    queryFn: () =>
      safe<Schedule[]>(
        () => api.get("/tax-schedules", { params: { year, company_id: companyId } }),
        []
      ),
  });
}

export function useCompaniesList() {
  return useQuery({
    queryKey: ["dash-companies"],
    // 활성 업체만 집계 (비활성/소프트삭제 제외). 백엔드에서 권한대로 스코프됨.
    queryFn: () =>
      safe<Company[]>(() => api.get("/companies", { params: { is_active: true } }), []),
  });
}
