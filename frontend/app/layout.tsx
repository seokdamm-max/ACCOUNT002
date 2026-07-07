import type { Metadata } from "next";
import "./globals.css";
import Providers from "./providers";
import AuthGuard from "@/components/providers/AuthGuard";
import InnerShell from "@/components/layout/InnerShell";

export const metadata: Metadata = {
  title: "AccAgent — 법인 회계 자동화",
  description: "5개 사업체 통합 회계 관리 플랫폼",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body className="antialiased">
        <Providers>
          <AuthGuard>
            <InnerShell>{children}</InnerShell>
          </AuthGuard>
        </Providers>
      </body>
    </html>
  );
}
