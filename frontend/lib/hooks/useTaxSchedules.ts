import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type ScheduleStatus = "PENDING" | "FILED" | "PAID" | "OVERDUE";

export type TaxSchedule = {
  id: number;
  company_id: number | null;
  schedule_type: string;
  tax_year: number;
  period_start: string;
  period_end: string;
  due_date: string;
  estimated_amount: number | null;
  actual_amount: number | null;
  status: ScheduleStatus;
  filed_date: string | null;
  notes: string | null;
};

export function useTaxSchedules(companyId?: number, year?: number) {
  return useQuery({
    queryKey: ["tax-schedules", companyId, year],
    queryFn: async (): Promise<TaxSchedule[]> => {
      try {
        const params: Record<string, unknown> = {};
        if (companyId !== undefined) params.company_id = companyId;
        if (year !== undefined) params.year = year;
        const { data } = await api.get<TaxSchedule[]>("/tax-schedules", { params });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useUpcomingSchedules(companyId?: number) {
  return useQuery({
    queryKey: ["tax-schedules-upcoming", companyId],
    queryFn: async (): Promise<TaxSchedule[]> => {
      try {
        const params: Record<string, unknown> = {};
        if (companyId !== undefined) params.company_id = companyId;
        const { data } = await api.get<TaxSchedule[]>("/tax-schedules/upcoming", { params });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useGenerateSchedules() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (year: number): Promise<{ created: number; skipped: number }> => {
      const { data } = await api.post<{ created: number; skipped: number }>(
        "/tax-schedules/generate",
        { year }
      );
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tax-schedules"] }),
  });
}

export function useFileSchedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (scheduleId: number): Promise<{ id: number; status: string }> => {
      const { data } = await api.post<{ id: number; status: string }>(
        `/tax-schedules/${scheduleId}/file`
      );
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tax-schedules"] }),
  });
}
