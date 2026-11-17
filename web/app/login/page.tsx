import { loadDashboard } from "@/lib/data";
import { TopBar } from "@/components/top-bar";
import { LoginForm } from "./login-form";

export const metadata = { title: "로그인 · spaceLog 팀 현황" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const [{ error }, { viewer }] = await Promise.all([searchParams, loadDashboard()]);

  return (
    <>
      <TopBar viewer={viewer} />
      <main className="mx-auto flex min-h-[calc(100dvh-48px)] max-w-[400px] flex-col justify-center px-4 py-10">
        <section aria-labelledby="login-title" className="panel overflow-hidden border-t-2 border-t-accent">
          <div className="border-b border-panel-line px-5 py-4">
            <h1 id="login-title" className="text-[18px] font-semibold">
              spaceLog 팀 현황
            </h1>
            <p className="mt-1 text-[13px] text-text-2">로그인하면 내 할 일과 작업 시간을 직접 관리할 수 있어요.</p>
          </div>
          {error === "confirm" && (
            <p className="border-b border-panel-line px-5 py-3 text-[13px] text-danger" role="alert">
              가입 확인 링크가 만료됐거나 잘못됐습니다. 다시 가입해 주세요.
            </p>
          )}
          <LoginForm />
        </section>
      </main>
    </>
  );
}
