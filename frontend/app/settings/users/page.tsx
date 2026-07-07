"use client";

import { useState } from "react";
import { useUsers, useApproveUser, useRejectUser, type AppUser } from "@/lib/hooks/useUsers";
import { roleLabel } from "@/constants/roles";
import UserCompanyAssignModal from "@/components/users/UserCompanyAssignModal";

const STATUS_BADGE: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-700",
  APPROVED: "bg-green-100 text-green-700",
  REJECTED: "bg-red-100 text-red-700",
};
const STATUS_LABEL: Record<string, string> = {
  PENDING: "승인 대기",
  APPROVED: "승인됨",
  REJECTED: "거절됨",
};

export default function UsersPage() {
  const { data: users = [], isLoading } = useUsers();
  const approve = useApproveUser();
  const reject = useRejectUser();
  const [assignUser, setAssignUser] = useState<AppUser | null>(null);

  const pending = users.filter((u) => u.approval_status === "PENDING");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-slate-500">
          전체 {users.length}명 ·{" "}
          <span className="font-medium text-amber-600">승인 대기 {pending.length}명</span>
        </p>
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-[13px] text-slate-400">불러오는 중...</div>
      ) : users.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 py-12 text-center text-[13px] text-slate-400">
          사용자가 없습니다. (관리자 권한이 필요할 수 있습니다.)
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <table className="min-w-full text-[13px]">
            <thead className="bg-slate-50 text-left text-[12px] text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">이메일</th>
                <th className="px-4 py-2.5 font-medium">이름</th>
                <th className="px-4 py-2.5 font-medium">권한</th>
                <th className="px-4 py-2.5 font-medium">상태</th>
                <th className="px-4 py-2.5 font-medium text-right">승인 / 거절</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u: AppUser) => (
                <tr key={u.id} className={u.approval_status === "PENDING" ? "bg-amber-50/40" : ""}>
                  <td className="px-4 py-2.5 text-slate-700">{u.email}</td>
                  <td className="px-4 py-2.5 text-slate-600">{u.full_name ?? "-"}</td>
                  <td className="px-4 py-2.5 text-slate-500">{roleLabel(u.role)}</td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                        STATUS_BADGE[u.approval_status] ?? "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {STATUS_LABEL[u.approval_status] ?? u.approval_status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-2">
                      {u.role !== "ADMIN" && u.approval_status === "APPROVED" && (
                        <button
                          onClick={() => setAssignUser(u)}
                          className="rounded-md border border-indigo-300 px-3 py-1 text-[12px] text-indigo-700 hover:bg-indigo-50"
                        >
                          업체 배정
                        </button>
                      )}
                      {u.approval_status !== "APPROVED" && (
                        <button
                          onClick={() => approve.mutate(u.id)}
                          disabled={approve.isPending}
                          className="rounded-md bg-indigo-600 px-3 py-1 text-[12px] text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                          승인
                        </button>
                      )}
                      {u.approval_status !== "REJECTED" && u.role !== "ADMIN" && (
                        <button
                          onClick={() => {
                            if (confirm(`"${u.email}" 가입을 거절(비활성화)하시겠습니까?`)) {
                              reject.mutate(u.id);
                            }
                          }}
                          disabled={reject.isPending}
                          className="rounded-md border border-slate-300 px-3 py-1 text-[12px] text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                        >
                          거절
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <UserCompanyAssignModal user={assignUser} onClose={() => setAssignUser(null)} />
    </div>
  );
}
