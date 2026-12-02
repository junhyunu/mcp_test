import { redirect } from "next/navigation";
import { loadViewer } from "@/lib/data";
import { safeNext } from "@/lib/next-path";
import { TopBar } from "@/components/top-bar";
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
      <TopBar viewer={viewer} />
      <main className="mx-auto flex min-h-[calc(100dvh-56px)] max-w-[400px] flex-col justify-center px-4 py-10">
        <section aria-labelledby="login-title" className="panel overflow-hidden border-t-2 border-t-accent">
          <div className="border-b border-panel-line px-5 py-4">
            <h1 id="login-title" className="text-[18px] font-semibold">
              dayLine 에 로그인
            </h1>
            <p className="mt-1 text-[13px] text-text-2">로그인하면 내 프로젝트의 할 일과 작업 기록을 관리할 수 있어요.</p>
          </div>
          <LoginForm
            next={next}
            initialMode={mode === "signup" ? "up" : "in"}
            error={error === "oauth" || error === "confirm" || error === "callback" ? error : undefined}
          />
        </section>
      </main>
    </>
  );
}
