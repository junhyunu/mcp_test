"use client";

import { useEffect } from "react";
import { signOut } from "@/app/actions";
import { TopBar } from "@/components/top-bar";

// 내 프로젝트 · 받은 초대를 불러오지 못했을 때.
// 상단 바는 내 정보를 다시 읽지 않는 모양(로고 · 테마)으로 그린다: 그 읽기도 실패할 수 있어서.
// 로고("/")는 로그인한 사람을 내 프로젝트로 다시 보낸다. 다른 곳으로 갈 길은 로그아웃 버튼으로 둔다
export default function ProjectsError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <>
      <TopBar viewer={{ kind: "guest" }} hideLogin />
      <main className="mx-auto flex min-h-[calc(100dvh-57px)] break-keep max-w-[440px] flex-col justify-center px-4 py-10">
        <section role="alert" aria-labelledby="err-title" className="panel border-t-2 border-t-danger px-5 py-6">
          <h1 id="err-title" className="text-[18px] font-semibold">
            내 프로젝트를 불러오지 못했어요
          </h1>
          <p className="mt-1.5 text-[13px] text-text-2">
            연결이 잠깐 끊겼을 수 있어요. 다시 시도해도 안 되면 잠시 뒤에 새로고침해 주세요.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => retry()} className="btn-primary h-11 min-h-11 sm:h-10 sm:min-h-10">
              다시 시도
            </button>
            <form action={signOut}>
              <button className="btn-ghost h-11 min-h-11 text-text-2 sm:h-10 sm:min-h-10">로그아웃</button>
            </form>
          </div>
        </section>
      </main>
    </>
  );
}
