import Link from "next/link";
import { LoginForm } from "./login-form";

export const metadata = { title: "로그인 · spaceLog 팀 현황" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pb-16 pt-6">
      <Link href="/" className="t-headline flex items-center gap-1 self-start text-blue">
        <svg aria-hidden viewBox="0 0 12 20" width="11" height="18">
          <path d="M10 2 2 10l8 8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        팀 현황
      </Link>
      <h1 className="t-large-title mt-6 px-1">로그인</h1>
      <p className="t-subhead mt-1 px-1 text-label-2">
        로그인하면 내 작업 시간을 기록하고 할 일 상태를 바꿀 수 있어요.
      </p>
      {error === "confirm" && (
        <p className="t-footnote mt-4 px-1 text-red" role="alert">
          가입 확인 링크가 만료됐거나 잘못됐습니다. 다시 가입해 주세요.
        </p>
      )}
      <LoginForm />
    </main>
  );
}
