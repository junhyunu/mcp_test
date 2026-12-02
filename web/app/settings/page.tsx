import Link from "next/link";
import { requireMember } from "@/lib/guard";
import { TopBar } from "@/components/top-bar";
import { Panel } from "@/components/dash/panel";
import { MyInfoForm } from "@/components/settings/my-info-form";

export const metadata = { title: "내 정보" };

// 내 계정 프로필 (프로젝트별 활동 · 나가기는 Task 10 에서 다시 짠다)
export default async function SettingsPage() {
  const viewer = await requireMember("/settings");

  return (
    <>
      <TopBar viewer={viewer} />
      <main className="mx-auto max-w-[960px] px-4 pb-16 pt-5 sm:px-6">
        <header className="mb-4">
          <h1 className="text-[22px] font-semibold tracking-tight">내 정보</h1>
          <p className="text-[13px] text-text-2">{viewer.email}</p>
        </header>

        <div className="grid grid-cols-1 gap-2 md:grid-cols-[1fr_340px]">
          <Panel id="info" label="프로필">
            <MyInfoForm me={{ github_id: viewer.member, name: viewer.name, role: viewer.role }} />
          </Panel>

          <div className="flex flex-col gap-2">
            <Link href="/settings/keys" className="panel row-hover flex items-center justify-between gap-3 px-4 py-3">
              <span>
                <span className="block text-[14px] font-semibold">Claude 연결 키</span>
                <span className="text-[12px] text-text-2">Claude 에게 말하면 내 작업을 대신 기록해요</span>
              </span>
              <svg aria-hidden viewBox="0 0 8 14" width="7" height="12" className="shrink-0 text-text-3">
                <path d="m1 1 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}
