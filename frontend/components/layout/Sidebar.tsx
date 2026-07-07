"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMe } from "@/lib/hooks/useAuth";

type NavItem = { href: string; label: string; icon: string; children?: NavItem[] };

// 신고 빈도/사용 빈도별 분류 (자주 쓰는 것 → 월간 → 분기 → 연간)
const NAV_GROUPS: {
  title: string;
  items: NavItem[];
}[] = [
  {
    title: "상시 · 자주 사용",
    items: [
      { href: "/dashboard", label: "대시보드", icon: "📊" },
      { href: "/tax-calendar", label: "세무 캘린더", icon: "📅" },
      { href: "/advisor", label: "AI 진단", icon: "🩺" },
      { href: "/chat", label: "AI 채팅", icon: "💬" },
      {
        href: "/fund",
        label: "자금일보",
        icon: "💵",
        children: [
          { href: "/cash-flow", label: "자금 흐름 현황", icon: "📊" },
          { href: "/fund-plan", label: "자금 운용안", icon: "📑" },
          { href: "/token-wallet", label: "토큰 지갑", icon: "🪙" },
        ],
      },
      { href: "/tax-invoices", label: "세금계산서", icon: "🧾" },
      { href: "/sales-receipts", label: "카드·현금매출", icon: "💳" },
      { href: "/bank-import", label: "통장·카드", icon: "🏦" },
      { href: "/ledger", label: "전표·장부", icon: "📒" },
      { href: "/employees", label: "직원 관리", icon: "👥" },
    ],
  },
  {
    title: "월간 신고 · 마감",
    items: [
      { href: "/payroll", label: "급여 관리", icon: "💰" },
      { href: "/withholding", label: "원천세 신고", icon: "📑" },
      { href: "/insurance-report", label: "4대보험 신고", icon: "🛡️" },
      { href: "/close-docs", label: "마감 자료", icon: "📂" },
      { href: "/card-usage", label: "카드내역 · 매칭", icon: "💳" },
      { href: "/period-close", label: "월마감", icon: "🔒" },
    ],
  },
  {
    title: "분기 신고",
    items: [
      { href: "/vat-return", label: "부가세 신고", icon: "📋" },
    ],
  },
  {
    title: "연간 · 결산",
    items: [
      { href: "/year-end", label: "연말정산", icon: "🗒️" },
      { href: "/severance", label: "퇴직금", icon: "💼" },
      { href: "/fixed-assets", label: "고정자산 · 감가상각", icon: "🏗️" },
      { href: "/reports", label: "재무제표", icon: "📈" },
      { href: "/reconciliation", label: "잔액대사", icon: "🧮" },
    ],
  },
];

// 하단 고정 설정 섹션 (adminOnly=주관리자만 노출)
const SETTINGS_NAV = [
  { href: "/settings/companies", label: "업체 관리", icon: "🏢" },
  { href: "/settings/bank-formats", label: "은행 양식", icon: "💱" },
  { href: "/settings/ai-registration", label: "AI등록", icon: "🤖" },
  { href: "/settings/users", label: "사용자 관리", icon: "👤", adminOnly: true },
  { href: "/settings/password", label: "비밀번호 변경", icon: "🔑" },
];

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function Sidebar({ open, onClose }: Props) {
  const pathname = usePathname();
  const { data: me } = useMe();
  const isAdmin = me?.role === "ADMIN";
  const settingsNav = SETTINGS_NAV.filter((i) => !i.adminOnly || isAdmin);

  // 그룹 접기/펼치기 (localStorage 기억)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try {
      const s = localStorage.getItem("nav_collapsed");
      if (s) setCollapsed(JSON.parse(s));
    } catch {
      /* noop */
    }
  }, []);
  const toggleGroup = (title: string) =>
    setCollapsed((prev) => {
      const next = { ...prev, [title]: !prev[title] };
      try {
        localStorage.setItem("nav_collapsed", JSON.stringify(next));
      } catch {
        /* noop */
      }
      return next;
    });

  const GroupHeader = ({ title }: { title: string }) => (
    <button
      onClick={() => toggleGroup(title)}
      className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 transition-colors hover:bg-slate-800/50 hover:text-slate-300"
    >
      <span>{title}</span>
      <span className="text-[9px] text-slate-500">{collapsed[title] ? "▸" : "▾"}</span>
    </button>
  );

  const renderItem = (item: NavItem) => {
    const active = pathname.startsWith(item.href);
    return (
      <div key={item.href}>
        <Link
          href={item.href}
          onClick={onClose}
          className={`group mb-0.5 flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] transition-colors ${
            active
              ? "bg-indigo-600 font-medium text-white shadow-sm"
              : "text-slate-300 hover:bg-slate-800 hover:text-white"
          }`}
        >
          <span className="text-sm">{item.icon}</span>
          {item.label}
        </Link>
        {item.children && (
          <div className="mb-0.5 ml-4 border-l border-slate-700 pl-2">
            {item.children.map((ch) => {
              const cActive = pathname.startsWith(ch.href);
              return (
                <Link
                  key={ch.href}
                  href={ch.href}
                  onClick={onClose}
                  className={`group mb-0.5 flex items-center gap-2 rounded-lg px-3 py-1.5 text-[12px] transition-colors ${
                    cActive
                      ? "bg-indigo-600 font-medium text-white shadow-sm"
                      : "text-slate-400 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  <span className="text-[12px]">{ch.icon}</span>
                  {ch.label}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* 모바일 백드롭 */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={onClose}
          aria-hidden
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 transform flex-col border-r border-slate-800 bg-slate-900 text-slate-200 transition-transform duration-200 ease-out lg:static lg:z-auto lg:w-56 lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800/70 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
              A
            </div>
            <div>
              <div className="text-[15px] font-semibold leading-tight text-white">AccAgent</div>
              <div className="text-[10px] uppercase tracking-wide text-slate-400">
                법인 회계 자동화
              </div>
            </div>
          </div>
          {/* 모바일 닫기 */}
          <button
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="메뉴 닫기"
          >
            ✕
          </button>
        </div>

        <nav className="nav-scroll flex-1 overflow-y-auto px-2.5 py-2">
          {NAV_GROUPS.map((group, gi) => (
            <div key={group.title} className={gi > 0 ? "mt-2" : ""}>
              <GroupHeader title={group.title} />
              {!collapsed[group.title] && <div className="mt-0.5">{group.items.map(renderItem)}</div>}
            </div>
          ))}
        </nav>

        {/* 설정 — 하단 고정 */}
        <div className="mt-auto border-t border-slate-800 px-2.5 pt-2 pb-2">
          <GroupHeader title="설정" />
          {!collapsed["설정"] && <div className="mt-0.5">{settingsNav.map(renderItem)}</div>}
        </div>

        <div className="px-5 py-3 text-[11px] text-slate-500">v1.0.0</div>
      </aside>
    </>
  );
}
