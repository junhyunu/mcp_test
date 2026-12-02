import Link from "next/link";
import { loadViewer } from "@/lib/data";
import { TopBar } from "@/components/top-bar";

// 없는 프로젝트와 내 프로젝트가 아닌 것을 똑같이 보여 준다 (있는지 없는지 알 수 없게)
export default async function ProjectNotFound() {
  const viewer = await loadViewer();

  return (
    <>
      <TopBar viewer={viewer} />
      <main className="mx-auto flex min-h-[calc(100dvh-48px)] max-w-[440px] flex-col justify-center px-4 py-10">
        <section aria-labelledby="nf-title" className="panel border-t-2 border-t-accent px-5 py-6">
          <h1 id="nf-title" className="text-[18px] font-semibold">
            프로젝트를 찾을 수 없어요
          </h1>
          <p className="mt-1.5 text-[13px] text-text-2">
            주소가 맞는지 확인해 주세요. 다른 사람의 프로젝트라면 그 프로젝트 관리자에게 초대를 받아야 볼 수 있어요.
          </p>
          <Link href="/projects" className="btn-primary mt-4 w-fit">
            내 프로젝트로
          </Link>
        </section>
      </main>
    </>
  );
}
