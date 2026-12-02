"use client";

import Link from "next/link";
import { useEffect } from "react";

// 프로젝트 설정을 불러오지 못했을 때
export default function SettingsError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[calc(100dvh-57px)] max-w-[440px] flex-col justify-center break-keep px-4 py-10">
      <section role="alert" aria-labelledby="err-title" className="panel border-t-2 border-t-danger px-5 py-6">
        <h1 id="err-title" className="text-[18px] font-semibold">
          프로젝트 설정을 불러오지 못했어요
        </h1>
        <p className="mt-1.5 text-[13px] text-text-2">
          연결이 잠깐 끊겼을 수 있어요. 다시 시도해도 안 되면 잠시 뒤에 새로고침해 주세요.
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
