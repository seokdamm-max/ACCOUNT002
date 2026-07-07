import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type InsuranceType = "NP" | "HI" | "EI" | "AI";

export const INSURANCE_META: Record<InsuranceType, { label: string; hasLtc: boolean; erOnly: boolean }> = {
  NP: { label: "국민연금", hasLtc: false, erOnly: false },
  HI: { label: "건강보험", hasLtc: true, erOnly: false },
  EI: { label: "고용보험", hasLtc: false, erOnly: false },
  AI: { label: "산재보험", hasLtc: false, erOnly: true },
};

export type NoticeRow = {
  name: string;
  rrn: string;
  employee_id: number | null;
  matched: boolean;
  ee: number;
  er: number;
  ltc_ee: number;
  ltc_er: number;
};

export type InsuranceNotice = {
  id: number;
  company_id: number;
  pay_year: number;
  pay_month: number;
  insurance_type: InsuranceType;
  orig_name: string;
  size: number;
  matched_count: number;
  total_count: number;
  applied: boolean;
  parsed: NoticeRow[];
  created_at: string;
};

export function useInsuranceNotices(companyId: number | null, year: number, month: number) {
  return useQuery({
    queryKey: ["insurance-notices", companyId, year, month],
    enabled: companyId != null,
    queryFn: async (): Promise<InsuranceNotice[]> => {
      try {
        const { data } = await api.get<InsuranceNotice[]>("/payroll/insurance-notices", {
          params: { company_id: companyId, year, month },
        });
        return data;
      } catch {
        return [];
      }
    },
  });
}

function invalidate(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ["insurance-notices"] });
  qc.invalidateQueries({ queryKey: ["payroll"] });
}

export function useUploadNotice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: {
      companyId: number; year: number; month: number; insuranceType: InsuranceType; file: File;
    }): Promise<InsuranceNotice> => {
      const fd = new FormData();
      fd.append("company_id", String(vars.companyId));
      fd.append("year", String(vars.year));
      fd.append("month", String(vars.month));
      fd.append("insurance_type", vars.insuranceType);
      fd.append("file", vars.file);
      const { data } = await api.post<InsuranceNotice>("/payroll/insurance-notices", fd);
      return data;
    },
    onSuccess: () => invalidate(qc),
  });
}

export function useUpdateNoticeRows() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id: number; rows: NoticeRow[] }): Promise<InsuranceNotice> => {
      const { data } = await api.put<InsuranceNotice>(`/payroll/insurance-notices/${vars.id}`, { rows: vars.rows });
      return data;
    },
    onSuccess: () => invalidate(qc),
  });
}

export type ApplyResult = { insurance_type: string; label: string; applied: number; skipped: number; missing: string[] };

export function useApplyNotice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<ApplyResult> => {
      const { data } = await api.post<ApplyResult>(`/payroll/insurance-notices/${id}/apply`);
      return data;
    },
    onSuccess: () => invalidate(qc),
  });
}

export function useDeleteNotice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      await api.delete(`/payroll/insurance-notices/${id}`);
    },
    onSuccess: () => invalidate(qc),
  });
}

export async function downloadNoticeFile(n: InsuranceNotice) {
  const res = await api.get(`/payroll/insurance-notices/${n.id}/file`, { responseType: "blob" });
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = n.orig_name;
  a.click();
  URL.revokeObjectURL(url);
}
