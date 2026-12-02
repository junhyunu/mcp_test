"use client";

import Link from "next/link";

// 초대 링크를 확인하지 못했을 때 (코드는 화면 · 콘솔에 남기지 않는다)
export default function JoinError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="mx-auto flex min-h-[calc(100dvh-56px)] max-w-[440px] flex-col justify-center break-keep px-4 py-10">
      <section role="alert" aria-labelledby="err-title" className="panel border-t-2 border-t-danger px-5 py-6">
        <h1 id="err-title" className="text-[18px] font-semibold">
          초대 링크를 확인하지 못했어요
        </h1>
        <p className="mt-1.5 text-[13px] text-text-2">
          연결이 잠깐 끊겼을 수 있어요. 다시 시도해도 안 되면 잠시 뒤에 링크를 다시 열어 주세요.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => retry()} className="btn-primary h-11 min-h-11 sm:h-10 sm:min-h-10">
            다시 시도
          </button>
          <Link href="/projects" className="btn-ghost h-11 min-h-11 sm:h-10 sm:min-h-10">
            내 프로젝트로
          </Link>
        </div>
      </section>
    </main>
  );
}
