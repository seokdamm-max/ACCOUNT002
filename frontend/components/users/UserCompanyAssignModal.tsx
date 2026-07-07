"use client";

import { useEffect, useState } from "react";
import { useCompanies } from "@/lib/hooks/useCompanies";
import { useUserCompanies, useSetUserCompanies, type AppUser } from "@/lib/hooks/useUsers";

interface Props {
  user: AppUser | null; // null = 닫힘
  onClose: () => void;
}

export default function UserCompanyAssignModal({ user, onClose }: Props) {
  const { data: companies = [] } = useCompanies(undefined); // 전체(주관리자만 이 화면 사용)
  const { data: assigned = [], isLoading } = useUserCompanies(user?.id ?? null);
  const setCompanies = useSetUserCompanies();
  const [checked, setChecked] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (user) setChecked(Object.fromEntries(assigned.map((id) => [id, true])));
  }, [user, assigned]);

  if (!user) return null;

  const toggle = (id: number) => setChecked((c) => ({ ...c, [id]: !c[id] }));

  async function save() {
    const ids = companies.filter((c) => checked[c.id]).map((c) => c.id);
    await setCompanies.mutateAsync({ userId: user!.id, companyIds: ids });
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="flex max-h-[85vh] w-full max-w-md flex-col rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">접근 업체 배정</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>
        <p className="mb-3 text-[12px] text-slate-500">
          <span className="font-medium text-slate-700">{user.email}</span> 보조관리자가 접근할 업체를 선택하세요.
        </p>

        {isLoading ? (
          <div className="py-8 text-center text-[13px] text-slate-400">불러오는 중...</div>
        ) : companies.length === 0 ? (
          <div className="py-8 text-center text-[13px] text-slate-400">등록된 업체가 없습니다.</div>
        ) : (
          <div className="flex-1 overflow-y-auto rounded-lg border border-slate-200">
            <ul className="divide-y divide-slate-100">
              {companies.map((c) => (
                <li key={c.id} className="flex items-center gap-2 px-3 py-2">
                  <input
                    type="checkbox"
                    checked={!!checked[c.id]}
                    onChange={() => toggle(c.id)}
                    id={`co-${c.id}`}
                  />
                  <label htmlFor={`co-${c.id}`} className="flex-1 cursor-pointer text-[13px] text-slate-700">
                    <span className="font-mono text-[11px] text-slate-400">{c.code}</span> {c.name}
                    {!c.is_active && <span className="ml-1 text-[11px] text-slate-400">(비활성)</span>}
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50"
          >
            취소
          </button>
          <button
            onClick={save}
            disabled={setCompanies.isPending}
            className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {setCompanies.isPending ? "저장 중..." : "배정 저장"}
          </button>
        </div>
      </div>
    </div>
  );
}
