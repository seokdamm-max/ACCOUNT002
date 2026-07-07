import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type Me = {
  id: number;
  email: string;
  full_name: string | null;
  role: "ADMIN" | "MANAGER";
  approval_status: "PENDING" | "APPROVED" | "REJECTED";
  must_change_password: boolean;
  is_active: boolean;
};

/** 현재 로그인 사용자 정보. 토큰이 있을 때만 동작. */
export function useMe(enabled = true) {
  return useQuery({
    queryKey: ["me"],
    enabled,
    retry: false,
    queryFn: async (): Promise<Me | null> => {
      try {
        const { data } = await api.get<Me>("/auth/me");
        return data;
      } catch {
        return null;
      }
    },
  });
}

export function useChangePassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      current_password: string;
      new_password: string;
      new_email?: string;
    }): Promise<Me> => {
      const { data } = await api.post<Me>("/auth/change-password", payload);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["me"] }),
  });
}
