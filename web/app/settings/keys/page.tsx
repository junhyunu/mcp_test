import Link from "next/link";
import { redirect } from "next/navigation";
import { loadDashboard, loadKeys } from "@/lib/data";
import { KeyManager } from "@/components/settings/key-manager";

export default async function KeysPage() {
  const { viewer } = await loadDashboard();
  if (viewer.kind !== "member") redirect("/");
  const keys = await loadKeys();

  return (
    <main className="mx-auto max-w-xl px-4 pb-24 pt-6 sm:px-6">
      <Link href="/settings" className="t-subhead text-blue">
        ‹ 내 정보
      </Link>
      <h1 className="t-large-title mt-2 px-1">Claude 연결 키</h1>
      <p className="t-subhead mt-1 px-1 text-label-2">
        이 키를 PC 에 등록하면 Claude 가 mylog 도구로 내 할 일과 작업 기록을 대신 남깁니다. 남의 것은 건드릴 수 없어요.
      </p>
      <div className="mt-6">
        <KeyManager keys={keys} />
      </div>
    </main>
  );
}
