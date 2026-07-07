"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMe } from "@/lib/hooks/useAuth";

const PW_PATH = "/settings/password";

/** must_change_password 인 사용자는 비밀번호를 바꾸기 전까지 다른 화면을 못 쓰게 막는다. */
export default function ForcePasswordChange() {
  const router = useRouter();
  const pathname = usePathname();
  const { data: me } = useMe();

  useEffect(() => {
    if (me?.must_change_password && pathname !== PW_PATH) {
      router.replace(PW_PATH);
    }
  }, [me, pathname, router]);

  return null;
}
