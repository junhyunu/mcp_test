import Link from "next/link";
import { redirect } from "next/navigation";
import { loadDashboard } from "@/lib/data";
import { teamCounts } from "@/lib/dashboard";
import { TopBar } from "@/components/top-bar";
import { Panel } from "@/components/dash/panel";
import { LeaveTeam, MyInfoForm } from "@/components/settings/my-info-form";

export default async function SettingsPage() {
  const { members, tasks, logs, viewer } = await loadDashboard();
  if (viewer.kind !== "member") redirect("/");
  const me = members.find((m) => m.github_id === viewer.member);
  if (!me) redirect("/");

  const mine = teamCounts(tasks.filter((t) => t.assignee === me.github_id));
  const hours = Math.round(logs.filter((l) => l.member === me.github_id).reduce((s, l) => s + l.hours, 0) * 10) / 10;

  return (
    <>
      <TopBar viewer={viewer} me={me} />
      <main className="mx-auto max-w-[960px] px-4 pb-16 pt-5 sm:px-6">
        <header className="mb-4">
          <h1 className="text-[22px] font-semibold tracking-tight">내 정보</h1>
          <p className="text-[13px] text-text-2">{viewer.email}</p>
        </header>

        <div className="grid grid-cols-1 gap-2 md:grid-cols-[1fr_340px]">
          <Panel id="info" label="프로필">
            <MyInfoForm me={me} />
          </Panel>

          <div className="flex flex-col gap-2">
            <Panel id="summary" label="내 활동">
              <dl className="grid grid-cols-3">
                {[
                  ["맡은 일", mine.total],
                  ["완료", mine.done],
                  ["누적 시간", `${hours}h`],
                ].map(([k, v], i) => (
                  <div key={k} className={`px-3 py-3 ${i ? "border-l border-panel-line" : ""}`}>
                    <dd className="num text-[22px] font-semibold">{v}</dd>
                    <dt className="text-[12px] text-text-2">{k}</dt>
                  </div>
                ))}
              </dl>
            </Panel>

            <Link href="/settings/keys" className="panel row-hover flex items-center justify-between gap-3 px-4 py-3">
              <span>
                <span className="block text-[14px] font-semibold">Claude 연결 키</span>
                <span className="text-[12px] text-text-2">Claude 에게 말하면 내 작업을 대신 기록해요</span>
              </span>
              <svg aria-hidden viewBox="0 0 8 14" width="7" height="12" className="shrink-0 text-text-3">
                <path d="m1 1 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>

            <Panel id="danger" label="팀 탈퇴" className="shadow-[inset_0_0_0_1px_var(--danger)]">
              <div className="flex flex-col gap-3 p-4">
                <p className="text-[13px] text-text-2">
                  계정 연결이 끊기고 Claude 연결 키가 폐기됩니다. 내 할 일과 작업 기록은 팀 현황에 남고, 지우는 건 관리자가 합니다.
                </p>
                <div>
                  <LeaveTeam />
                </div>
              </div>
            </Panel>
          </div>
        </div>
      </main>
    </>
  );
}
