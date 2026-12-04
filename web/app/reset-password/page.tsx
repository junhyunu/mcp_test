import { redirect } from "next/navigation";
import { loadViewer } from "@/lib/data";
import { safeNext } from "@/lib/next-path";
import { forgotPath, RESET_ERRORS, resetErrorKey } from "@/lib/auth-form";
import { TopBar } from "@/components/top-bar";
import { AuthCard } from "@/components/auth-card";
import { ResetForm } from "./reset-form";

export const metadata = { title: "새 비밀번호" };

// 재설정 메일의 링크(/auth/callback?flow=recovery)로 로그인된 뒤 오는 곳: 새 비밀번호를 정한다.
// 로그인 전이면 /forgot 으로 (proxy.ts 의 로그인 필요 목록에 넣지 않는다: /login 이 아니라 /forgot 으로 보내야 해서)
export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const [{ next: rawNext, error }, viewer] = await Promise.all([searchParams, loadViewer()]);
  const next = safeNext(typeof rawNext === "string" ? rawNext : null);
  if (viewer.kind === "guest") redirect(forgotPath(next));
  // 로그아웃하고 링크 다시 받기가 실패했을 때 (정해 둔 문구만)
  const errorKey = resetErrorKey(error);

  return (
    <>
      <TopBar viewer={viewer} />
      <AuthCard
        id="reset-title"
        title="새 비밀번호 정하기"
        descriptionGap={8}
        description={
          <>
            <span className="mb-1 block truncate font-medium text-text" title={viewer.email}>
              {viewer.email}
            </span>
            이 계정에서 쓸 새 비밀번호를 적어 주세요.
          </>
        }
      >
        <ResetForm next={next} email={viewer.email} notice={errorKey && RESET_ERRORS[errorKey]} />
      </AuthCard>
    </>
  );
}
