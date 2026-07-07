"use client";

import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import CompanySwitcher from "./CompanySwitcher";
import { useMe } from "@/lib/hooks/useAuth";
import { roleLabel } from "@/constants/roles";

const TITLES: Record<string, string> = {
  "/payroll": "급여 관리",
  "/dashboard": "통합 대시보드",
  "/employees": "직원 관리",
  "/fund": "자금일보",
  "/sales-receipts": "카드·현금매출",
  "/vat-return": "부가세 신고",
  "/withholding": "원천세 신고",
  "/insurance-report": "4대보험 신고",
  "/severance": "퇴직금",
  "/year-end": "연말정산",
  "/ledger": "전표·장부",
  "/fixed-assets": "고정자산",
  "/reconciliation": "잔액대사",
  "/period-close": "월마감",
  "/settings/companies": "업체 관리",
  "/settings/bank-formats": "은행 양식",
  "/settings/ai-registration": "AI 등록",
  "/settings/users": "사용자 관리",
  "/settings/password": "비밀번호 변경",
  "/agents": "AI 등록",
  "/chat": "AI 채팅",
  "/advisor": "AI 진단",
};

export default function TopBar({ onMenuClick }: { onMenuClick?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  const { data: me } = useMe();

  const title =
    Object.entries(TITLES).find(([k]) => pathname.startsWith(k))?.[1] ?? "AccAgent";

  function logout() {
    if (typeof window !== "undefined") localStorage.removeItem("access_token");
    qc.clear();
    router.replace("/login");
  }

  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-2">
        {/* 모바일 햄버거 */}
        <button
          onClick={onMenuClick}
          className="-ml-1 rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="메뉴 열기"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <h1 className="truncate text-base font-medium text-slate-800">{title}</h1>
      </div>
      <div className="flex items-center gap-2 sm:gap-3">
        <CompanySwitcher />
        {me && (
          <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
            <div className="hidden text-right sm:block">
              <div className="text-[12px] font-medium text-slate-700">{me.full_name || me.email}</div>
              <div className="text-[10px] text-slate-400">{roleLabel(me.role)}</div>
            </div>
            <button
              onClick={logout}
              title="로그아웃"
              className="rounded-md border border-slate-300 px-2.5 py-1 text-[12px] text-slate-600 hover:bg-slate-50"
            >
              로그아웃
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
