import Link from "next/link";
import { loadViewer } from "@/lib/data";
import { TopBar } from "@/components/top-bar";
import { DiscussBackLink } from "@/components/discuss/back-link";

// 없는 번호 · 지운 논의. 프로젝트가 없거나 내 것이 아닐 때도 여기로 온다 (있는지 없는지 알 수 없게 같은 문구)
export default async function DiscussionNotFound() {
  const viewer = await loadViewer();

  return (
    <>
      <TopBar viewer={viewer} />
      <main className="mx-auto flex min-h-[calc(100dvh-57px)] max-w-[440px] flex-col justify-center px-4 py-10 break-keep">
        <section aria-labelledby="nf-title" className="panel border-t-2 border-t-accent px-5 py-6">
          <h1 id="nf-title" className="text-[18px] font-semibold">
            논의를 찾을 수 없어요
          </h1>
          <p className="mt-1.5 text-[13px] text-text-2">
            지워졌거나 주소가 틀렸을 수 있어요. 다른 사람의 프로젝트라면 그 프로젝트에 초대를 받아야 볼 수 있어요.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <DiscussBackLink />
            <Link href="/projects" className="btn-ghost h-11 min-h-11 text-text-2 sm:h-10 sm:min-h-10">
              내 프로젝트로
            </Link>
          </div>
        </section>
      </main>
    </>
  );
}
