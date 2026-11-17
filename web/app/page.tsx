import Link from "next/link";
import { loadDashboard } from "@/lib/data";
import { signOut } from "@/app/actions";
import { ProgressRibbon } from "@/components/progress-ribbon";
import { MemberBoard } from "@/components/member-board";
import { DueSoon } from "@/components/due-soon";
import { RecentLogs } from "@/components/recent-logs";
import { TaskList } from "@/components/task-list";
import { LogWorkForm } from "@/components/log-work-form";
import { RegisterForm } from "@/components/register-form";
import { AddTaskForm } from "@/components/add-task-form";

export default async function Home() {
  const { members, tasks, logs, viewer, today } = await loadDashboard();
  const me = viewer.kind === "member" ? members.find((m) => m.github_id === viewer.member) : undefined;
  const isAdmin = viewer.kind === "member" && viewer.admin;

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
              {isAdmin && (
                <Link href="/admin" className="t-subhead font-semibold text-blue">
                  관리자
                </Link>
              )}
              {me ? (
                <Link href="/settings" className="t-subhead text-label-2 underline-offset-2 hover:underline">
                  {me.name}
                  <span className="hidden sm:inline"> ({me.github_id})</span>
                </Link>
              ) : (
                <span className="t-subhead hidden text-label-2 sm:inline">{viewer.email}</span>
              )}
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

        {viewer.kind === "unlinked" && <RegisterForm />}

        <div className="grid gap-9 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 space-y-9">
            <ProgressRibbon tasks={tasks} />
            <MemberBoard members={members} tasks={tasks} logs={logs} today={today} me={me?.github_id} />
            <TaskList tasks={tasks} members={members} logs={logs} me={me?.github_id} />
          </div>

          <aside className="space-y-9">
            {me && <AddTaskForm />}
            {me && (
              <LogWorkForm
                tasks={tasks.filter((t) => t.status !== "완료")}
                myTaskIds={tasks.filter((t) => t.assignee === me.github_id).map((t) => t.id)}
              />
            )}
            {viewer.kind === "guest" && (
              <div className="group p-5">
                <p className="t-headline">작업을 기록하려면 로그인하세요</p>
                <p className="t-subhead mt-1 text-label-2">
                  로그인하고 팀원으로 등록하면 내 할 일과 작업 시간을 직접 관리할 수 있습니다.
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
            <RecentLogs logs={logs.slice(0, 8)} tasks={tasks} members={members} me={me?.github_id} />
          </aside>
        </div>
      </main>
    </>
  );
}
