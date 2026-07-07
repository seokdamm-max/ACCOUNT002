"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "@/components/layout/Sidebar";
import TopBar from "@/components/layout/TopBar";
import ForcePasswordChange from "@/components/providers/ForcePasswordChange";
import FloatingChat from "@/components/chat/FloatingChat";

const NO_SHELL_PATHS = ["/login", "/signup"];

export default function InnerShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // 경로 이동 시 모바일 사이드바 자동 닫기
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  if (NO_SHELL_PATHS.includes(pathname)) {
    return <>{children}</>;
  }

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <ForcePasswordChange />
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar onMenuClick={() => setSidebarOpen(true)} />
        <main className="thin-scroll flex-1 overflow-auto p-4 sm:p-6">{children}</main>
      </div>
      <FloatingChat />
    </div>
  );
}
