import { loadDashboard } from "@/lib/data";
import { hoursInWeek, memberRows, myToday } from "@/lib/dashboard";
import { TopBar } from "@/components/top-bar";
import { MyToday, MyTodayPlaceholder } from "@/components/dash/my-today";
import { Heatmap, KpiDue, KpiProgress, RecentFeed } from "@/components/dash/team-panels";
import { TeamTasks } from "@/components/dash/team-tasks";

export default async function Home({ searchParams }: { searchParams: Promise<{ due?: string }> }) {
  const [{ members, tasks, logs, viewer, today }, { due }] = await Promise.all([loadDashboard(), searchParams]);
  const me = viewer.kind === "member" ? members.find((m) => m.github_id === viewer.member) : undefined;
  const mine = me ? myToday(tasks, me.github_id, today) : undefined;

  const todayLabel = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date());

  return (
    <>
      <TopBar viewer={viewer} me={me} />

      <main className="mx-auto max-w-[1440px] px-4 pb-16 pt-5 sm:px-6">
        <header className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-[22px] font-semibold tracking-tight">팀 현황</h1>
          <p className="text-[13px] text-text-2">
            {todayLabel} · 팀원 <span className="num">{members.filter((m) => !m.left).length}</span>명 · 할 일{" "}
            <span className="num">{tasks.length}</span>개
          </p>
        </header>

        {/* 노트북: 12칸 격자 · 태블릿: 2열 · 휴대폰: 1열 (내 오늘 → 숫자 → 팀) */}
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-12">
          <div className="md:col-span-2 lg:col-span-5 lg:row-span-2 lg:self-stretch [&>section]:h-full">
            {me && mine ? (
              <MyToday
                me={me}
                open={mine.open}
                doneThisWeek={mine.doneThisWeek}
                weekHours={hoursInWeek(logs, me.github_id, today)}
                tasks={tasks}
                logs={logs}
                today={today}
              />
            ) : (
              <MyTodayPlaceholder kind={viewer.kind === "guest" ? "guest" : "unlinked"} />
            )}
          </div>
          <KpiProgress tasks={tasks} />
          <KpiDue tasks={tasks} members={members} today={today} me={me?.github_id} />
          <Heatmap rows={memberRows(members, tasks, logs, today)} me={me?.github_id} today={today} />
          <TeamTasks
            key={due === "7" ? "due7" : "all"}
            tasks={tasks}
            members={members}
            logs={logs}
            me={me?.github_id}
            today={today}
            initialFilter={due === "7" ? "마감 7일" : "전체"}
          />
          <RecentFeed logs={logs.slice(0, 8)} tasks={tasks} members={members} me={me?.github_id} />
        </div>
      </main>
    </>
  );
}
