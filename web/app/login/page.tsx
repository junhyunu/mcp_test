import Link from "next/link";
import { redirect } from "next/navigation";
import { loadViewer } from "@/lib/data";
import { safeNext } from "@/lib/next-path";
import { TopBar } from "@/components/top-bar";
import { AuthCard } from "@/components/auth-card";
import { loginErrorKey } from "@/lib/auth-form";
import { LoginForm } from "./login-form";

export const metadata = { title: "로그인" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const [{ error, next: rawNext, mode }, viewer] = await Promise.all([searchParams, loadViewer()]);
  // 로그인 뒤 돌아갈 곳: 우리 사이트 안 경로만 (아니면 내 프로젝트)
  const next = safeNext(typeof rawNext === "string" ? rawNext : null);

  // 이미 로그인했으면 가려던 곳으로 (프로필이 없으면 그 화면의 문이 /welcome 으로 보낸다)
  if (viewer.kind !== "guest") redirect(next);

  return (
    <>
      <TopBar viewer={viewer} hideLogin />
      <AuthCard
        id="login-title"
        title="DayLine 에 로그인"
        description="로그인하면 내 프로젝트의 할 일과 작업 기록을 관리할 수 있어요."
        footer={
          <nav aria-label="약관" className="mt-3 flex items-center justify-center text-[12px] text-text-2">
            <Link href="/privacy" className="inline-flex min-h-11 items-center rounded px-2 hover:text-text sm:min-h-10">
              개인정보처리방침
            </Link>
            <span aria-hidden>·</span>
            <Link href="/terms" className="inline-flex min-h-11 items-center rounded px-2 hover:text-text sm:min-h-10">
              서비스 약관
            </Link>
          </nav>
        }
      >
        <LoginForm next={next} initialMode={mode === "signup" ? "up" : "in"} error={loginErrorKey(error)} />
      </AuthCard>
    </>
  );
}
