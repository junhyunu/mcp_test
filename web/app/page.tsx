import Link from "next/link";
import { loadDashboard } from "@/lib/data";
import { signOut } from "@/app/actions";
import { ProgressRibbon } from "@/components/progress-ribbon";
import { MemberBoard } from "@/components/member-board";
import { DueSoon } from "@/components/due-soon";
import { RecentLogs } from "@/components/recent-logs";
import { TaskList } from "@/components/task-list";
import { LogWorkForm } from "@/components/log-work-form";
import { ClaimForm } from "@/components/claim-form";

export default async function Home() {
  const { members, tasks, logs, viewer, today } = await loadDashboard();
  const canEdit = viewer.kind === "member";
  const me = canEdit ? members.find((m) => m.github_id === viewer.member) : undefined;

  const todayLabel = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date());

  return (
    <>
      <nav className="nav-material sticky top-0 z-20">
        <div className="mx-auto flex h-13 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <span className="t-headline">spaceLog</span>
          {viewer.kind === "guest" ? (
            <Link
              href="/login"
              className="pressable t-subhead rounded-full bg-blue px-4 py-1.5 font-semibold text-white"
            >
              로그인
            </Link>
          ) : (
            <form action={signOut} className="flex items-center gap-3">
              <span className="t-subhead hidden text-label-2 sm:inline">
                {me ? `${me.name} (${me.github_id})` : viewer.email}
              </span>
              <button className="pressable t-subhead rounded-full bg-fill px-4 py-1.5 font-semibold text-blue">
                로그아웃
              </button>
            </form>
          )}
        </div>
      </nav>

      <main className="mx-auto max-w-5xl px-4 pb-24 sm:px-6">
        <header className="px-1 pb-6 pt-4">
          <h1 className="t-large-title">팀 현황</h1>
          <p className="t-subhead mt-1 text-label-2">{todayLabel}</p>
        </header>

        {viewer.kind === "unlinked" && <ClaimForm members={members.filter((m) => !m.claimed)} />}

        <div className="grid gap-9 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 space-y-9">
            <ProgressRibbon tasks={tasks} />
            <MemberBoard members={members} tasks={tasks} logs={logs} today={today} me={me?.github_id} />
            <TaskList tasks={tasks} members={members} canEdit={canEdit} me={me?.github_id} />
          </div>

          <aside className="space-y-9">
            {canEdit && me && (
              <LogWorkForm
                tasks={tasks.filter((t) => t.status !== "완료")}
                myTaskIds={tasks.filter((t) => t.assignee === me.github_id).map((t) => t.id)}
              />
            )}
            {viewer.kind === "guest" && (
              <div className="group p-5">
                <p className="t-headline">작업을 기록하려면 로그인하세요</p>
                <p className="t-subhead mt-1 text-label-2">
                  로그인하면 내 작업 시간을 남기고 할 일 상태를 바꿀 수 있습니다.
                </p>
                <Link
                  href="/login"
                  className="pressable t-headline mt-4 block rounded-full bg-blue py-3 text-center text-white"
                >
                  로그인
                </Link>
              </div>
            )}
            <DueSoon tasks={tasks} members={members} today={today} />
            <RecentLogs logs={logs.slice(0, 8)} tasks={tasks} members={members} />
          </aside>
        </div>
      </main>
    </>
  );
}
