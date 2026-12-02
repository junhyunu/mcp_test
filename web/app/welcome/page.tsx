import { redirect } from "next/navigation";
import { loadViewer } from "@/lib/data";
import { loginPath, safeNext } from "@/lib/next-path";
import { TopBar } from "@/components/top-bar";
import { RegisterForm } from "@/components/register-form";

export const metadata = { title: "프로필 등록" };

// 로그인했지만 프로필이 없는 사람이 처음 오는 곳. 등록하면 가려던 곳(next)으로 돌아간다
export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  const [{ next: rawNext }, viewer] = await Promise.all([searchParams, loadViewer()]);
  const raw = typeof rawNext === "string" ? rawNext : null;
  const next = safeNext(raw);

  // 로그인 전: 로그인한 뒤 이 화면(가려던 곳 포함)으로 다시 온다
  if (viewer.kind === "guest") redirect(loginPath(raw ? `/welcome?next=${encodeURIComponent(next)}` : "/welcome"));
  // 이미 등록한 사람
  if (viewer.kind === "member") redirect(next);

  return (
    <>
      <TopBar viewer={viewer} />
      <main className="mx-auto flex min-h-[calc(100dvh-48px)] max-w-[440px] flex-col justify-center px-4 py-10">
        <section aria-labelledby="welcome-title" className="panel border-t-2 border-t-accent">
          <div className="border-b border-panel-line px-5 py-4">
            <h1 id="welcome-title" className="text-[18px] font-semibold">
              프로필을 등록해 주세요
            </h1>
            <p className="mt-1 text-[13px] text-text-2">
              팀원에게 보일 이름과 아이디예요. 등록하면 바로 시작할 수 있어요.
            </p>
            {viewer.email && (
              <p className="mt-2 truncate text-[12px] text-text-3" title={viewer.email}>
                {viewer.email} 로 로그인했어요
              </p>
            )}
          </div>
          <div className="px-5 pb-5 pt-4">
            <RegisterForm next={next} suggestedName={viewer.suggestedName} />
          </div>
        </section>
      </main>
    </>
  );
}
