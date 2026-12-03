"use client";

import { useEffect } from "react";

// 논의 화면(목록 · 올리기 · 자세히 보기)을 불러오지 못했을 때
export default function DiscussError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[calc(100dvh-57px)] max-w-[440px] flex-col justify-center break-keep px-4 py-10">
      <section role="alert" aria-labelledby="err-title" className="panel border-t-2 border-t-danger px-5 py-6">
        <h1 id="err-title" className="text-[18px] font-semibold">
          논의를 불러오지 못했어요
        </h1>
        <p className="mt-1.5 text-[13px] text-text-2">
          연결이 잠깐 끊겼을 수 있어요. 다시 시도해도 안 되면 잠시 뒤에 새로고침해 주세요.
        </p>
        <button type="button" onClick={() => retry()} className="btn-primary mt-4 h-11 min-h-11 sm:h-10 sm:min-h-10">
          다시 시도
        </button>
      </section>
    </main>
  );
}
