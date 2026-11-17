import Link from "next/link";
import { redirect } from "next/navigation";
import { loadDashboard, loadKeys } from "@/lib/data";
import { TopBar } from "@/components/top-bar";
import { KeyManager } from "@/components/settings/key-manager";

export default async function KeysPage() {
  const { members, viewer } = await loadDashboard();
  if (viewer.kind !== "member") redirect("/");
  const me = members.find((m) => m.github_id === viewer.member);
  const keys = await loadKeys();

  return (
    <>
      <TopBar viewer={viewer} me={me} />
      <main className="mx-auto max-w-[960px] px-4 pb-16 pt-5 sm:px-6">
        <nav aria-label="위치" className="mb-1 text-[12px] text-text-2">
          <Link href="/settings" className="hover:text-text hover:underline">
            내 정보
          </Link>
          <span aria-hidden className="mx-1.5 text-text-3">/</span>
          <span>Claude 연결 키</span>
        </nav>
        <header className="mb-4">
          <h1 className="text-[22px] font-semibold tracking-tight">Claude 연결 키</h1>
          <p className="max-w-[64ch] text-[13px] text-text-2">
            이 키를 PC 에 등록하면 Claude 가 mylog 도구로 내 할 일과 작업 기록을 대신 남깁니다. 남의 것은 건드릴 수 없어요.
          </p>
        </header>
        <KeyManager keys={keys} />
      </main>
    </>
  );
}
