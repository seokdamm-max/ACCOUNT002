import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type AppUser = {
  id: number;
  email: string;
  full_name: string | null;
  role: "ADMIN" | "MANAGER";
  approval_status: "PENDING" | "APPROVED" | "REJECTED";
  is_active: boolean;
};

/** 사용자 목록 (ADMIN). approvalStatus 로 필터 가능. */
export function useUsers(approvalStatus?: string) {
  return useQuery({
    queryKey: ["users", approvalStatus ?? null],
    queryFn: async (): Promise<AppUser[]> => {
      try {
        const params: Record<string, string> = {};
        if (approvalStatus) params.approval_status = approvalStatus;
        const { data } = await api.get<AppUser[]>("/auth/users", { params });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useApproveUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (userId: number): Promise<AppUser> => {
      const { data } = await api.post<AppUser>(`/auth/users/${userId}/approve`);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }),
  });
}

export function useRejectUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (userId: number): Promise<AppUser> => {
      const { data } = await api.post<AppUser>(`/auth/users/${userId}/reject`);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }),
  });
}

/** 사용자의 접근 가능 업체 id 목록 (주관리자). */
export function useUserCompanies(userId: number | null) {
  return useQuery({
    queryKey: ["user-companies", userId],
    enabled: userId !== null,
    queryFn: async (): Promise<number[]> => {
      try {
        const { data } = await api.get<{ company_ids: number[] }>(`/auth/users/${userId}/companies`);
        return data.company_ids;
      } catch {
        return [];
      }
    },
  });
}

export function useSetUserCompanies() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { userId: number; companyIds: number[] }): Promise<void> => {
      await api.put(`/auth/users/${vars.userId}/companies`, { company_ids: vars.companyIds });
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["user-companies", vars.userId] });
    },
  });
}
