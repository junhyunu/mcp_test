import Link from "next/link";
import { loadKeys } from "@/lib/data";
import { requireMember } from "@/lib/guard";
import { TopBar } from "@/components/top-bar";
import { KeyManager } from "@/components/settings/key-manager";

export const metadata = { title: "Claude 연결 키" };

export default async function KeysPage() {
  const viewer = await requireMember("/settings/keys");
  const keys = await loadKeys();

  return (
    <>
      <TopBar viewer={viewer} />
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
            이 키를 PC 에 <code className="num text-[12px]">DAYLINE_KEY</code> 로 등록하면 Claude 가 내 할 일과 작업 기록을 대신 남겨요. 키
            하나로 내가 속한 모든 프로젝트에 닿고, 어느 프로젝트인지는 코드 폴더의 <code className="num text-[12px]">.dayline.json</code> 으로
            정해요(각 프로젝트 설정에서 복사). 남의 것은 건드릴 수 없어요.
          </p>
        </header>
        <KeyManager keys={keys} />
      </main>
    </>
  );
}
