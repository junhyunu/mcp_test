import type { Metadata } from "next";
import { loadPendingDiscussions, loadProject, loadProjects } from "@/lib/data";
import { requireProject } from "@/lib/guard";
import { pathWithQuery } from "@/lib/next-path";
import { myToday } from "@/lib/dashboard";
import { TopBar } from "@/components/top-bar";
import { MyToday } from "@/components/dash/my-today";
import { KpiDue, KpiProgress } from "@/components/dash/team-panels";
import { RecentFeed } from "@/components/dash/recent-feed";
import { TeamTasks } from "@/components/dash/team-tasks";
import { InviteNudge } from "@/components/members/invite-nudge";
import { PendingDiscussions } from "@/components/dash/pending-discussions";

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  // 내 프로젝트가 아니면 이름을 내보내지 않는다 (loadProject 는 요청 안에서 한 번만 읽힌다)
  const data = await loadProject(slug);
  return { title: data?.project.name ?? "프로젝트" };
}

export default async function ProjectDashboard({ params, searchParams }: PageProps<"/p/[slug]">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const { due } = query;
  // 로그인 뒤 이 화면(쿼리 포함)으로 돌아오게
  const { viewer, project, members, tasks, logs, today } = await requireProject(slug, pathWithQuery(`/p/${slug}`, query));
  const [projects, pending] = await Promise.all([loadProjects(), loadPendingDiscussions(project.slug)]);
  const now = new Date();
  const me = project.me;
  const mine = myToday(tasks, me.github_id, today);
  const dueFilter = due === "7";
  const activeCount = members.filter((m) => !m.left).length;
  // 갓 만든 프로젝트: 관리자에게만, 팀원이 나 혼자일 때 팀 패널 자리에 초대 안내 (2명이 되면 사라진다)
  const nudge = me.is_admin && activeCount === 1;
  // 진행률 칸 위에 쌓는 카드: 투표 기다리는 논의(있을 때만) · 초대 안내
  const sideStack = nudge || pending.length > 0;

  const todayLabel = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(now);

  return (
    <>
      <TopBar
        viewer={viewer}
        project={{ slug: project.slug, name: project.name, isAdmin: me.is_admin }}
        projects={projects}
        pendingCount={pending.length}
      />

      <main className="mx-auto max-w-[1440px] px-4 pb-16 pt-5 sm:px-6">
        <header className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h1 title={project.name} className="min-w-0 max-w-full truncate text-[22px] font-semibold tracking-tight">
            {project.name}
          </h1>
          <p className="text-[13px] text-text-2">
            {todayLabel} · 팀원 <span className="num">{activeCount}</span>명 · 할 일{" "}
            <span className="num">{tasks.length}</span>개
          </p>
        </header>

        {/* 노트북: 12칸 격자 · 태블릿: 2열 · 휴대폰: 1열 (내 오늘 → 숫자 → 팀) */}
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-12">
          <div className="md:col-span-2 lg:col-span-5 lg:row-span-2 lg:self-stretch [&>section]:h-full">
            <MyToday
              slug={project.slug}
              me={me}
              open={mine.open}
              doneThisWeek={mine.doneThisWeek}
              tasks={tasks}
              logs={logs}
              today={today}
            />
          </div>
          {sideStack ? (
            <div className="flex min-w-0 flex-col gap-2 lg:col-span-3 lg:row-span-2 [&>section:last-child]:flex-1">
              <PendingDiscussions slug={project.slug} items={pending} now={now} />
              {nudge && <InviteNudge slug={project.slug} />}
              <KpiProgress tasks={tasks} />
            </div>
          ) : (
            <KpiProgress tasks={tasks} />
          )}
          <KpiDue slug={project.slug} tasks={tasks} members={members} today={today} me={me.github_id} />
          <TeamTasks
            key={dueFilter ? "due7" : "all"}
            slug={project.slug}
            tasks={tasks}
            members={members}
            logs={logs}
            me={me.github_id}
            today={today}
            initialFilter={dueFilter ? "마감 7일" : "전체"}
          />
          <RecentFeed slug={project.slug} logs={logs} tasks={tasks} members={members} me={me.github_id} today={today} />
        </div>
      </main>
    </>
  );
}
