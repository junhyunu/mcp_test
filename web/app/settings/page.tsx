import Link from "next/link";
import { redirect } from "next/navigation";
import { loadDashboard } from "@/lib/data";
import { MyInfoForm } from "@/components/settings/my-info-form";

export default async function SettingsPage() {
  const { members, viewer } = await loadDashboard();
  if (viewer.kind !== "member") redirect("/");
  const me = members.find((m) => m.github_id === viewer.member);
  if (!me) redirect("/");

  return (
    <main className="mx-auto max-w-xl px-4 pb-24 pt-6 sm:px-6">
      <Link href="/" className="t-subhead text-blue">
        ‹ 팀 현황
      </Link>
      <h1 className="t-large-title mt-2 px-1">내 정보</h1>
      <p className="t-subhead mt-1 px-1 text-label-2">{viewer.email}</p>

      <div className="mt-6 space-y-9">
        <MyInfoForm me={me} />
        <Link href="/settings/keys" className="group pressable flex items-center justify-between px-5 py-4">
          <span>
            <span className="t-headline block">Claude 연결 키</span>
            <span className="t-subhead text-label-2">Claude 에게 말하면 내 작업을 대신 기록하게 해요</span>
          </span>
          <span aria-hidden className="text-label-3">
            ›
          </span>
        </Link>
      </div>
    </main>
  );
}
