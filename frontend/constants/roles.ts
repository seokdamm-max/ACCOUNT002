// 역할 라벨. ADMIN=주관리자(전체 총괄), MANAGER=보조관리자(권한 업체만).
export const ROLE_LABEL: Record<string, string> = {
  ADMIN: "주관리자",
  MANAGER: "보조관리자",
};

export function roleLabel(role: string): string {
  return ROLE_LABEL[role] ?? role;
}

export function isPrimaryAdmin(role: string | undefined): boolean {
  return role === "ADMIN";
}
