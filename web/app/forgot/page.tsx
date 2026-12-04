import { redirect } from "next/navigation";
import { loadViewer } from "@/lib/data";
import { safeNext } from "@/lib/next-path";
import { resetPasswordPath } from "@/lib/auth-form";
import { TopBar } from "@/components/top-bar";
import { AuthCard } from "@/components/auth-card";
import { ForgotForm } from "./forgot-form";

export const metadata = { title: "비밀번호 재설정" };

// 비밀번호를 잊었을 때: 이메일을 받아 재설정 링크를 보낸다. 링크는 /auth/callback?flow=recovery → /reset-password
export default async function ForgotPage({ searchParams }: PageProps<"/forgot">) {
  const [{ next: rawNext }, viewer] = await Promise.all([searchParams, loadViewer()]);
  // 로그인 화면으로 돌아갈 때 · 새 비밀번호를 정한 뒤 갈 곳. 우리 사이트 안 경로만
  const next = safeNext(typeof rawNext === "string" ? rawNext : null);

  // 이미 로그인했으면 메일 없이 바로 새 비밀번호를 정한다 (가려던 곳은 그대로)
  if (viewer.kind !== "guest") redirect(resetPasswordPath(next));

  return (
    <>
      <TopBar viewer={viewer} />
      <AuthCard id="forgot-title" title="비밀번호 재설정" descriptionGap={8} description={<>가입한 이메일을 적으면<br />새 비밀번호를 정하는 링크를 보내 드려요.</>}>
        <ForgotForm next={next} />
      </AuthCard>
    </>
  );
}
