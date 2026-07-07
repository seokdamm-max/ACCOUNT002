import { redirect } from "next/navigation";

// AI 등록은 설정 > AI등록 으로 이동했다. 기존 링크 보존용 리다이렉트.
export default function AgentsRedirect() {
  redirect("/settings/ai-registration");
}
