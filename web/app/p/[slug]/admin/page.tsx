import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadProject, loadProjects } from "@/lib/data";
import { requireProject } from "@/lib/guard";
import { pathWithQuery } from "@/lib/next-path";
import { displayName } from "@/lib/ui";
import type { AdminLog, AdminTask, PersonOption } from "@/components/admin/admin-tables";
import { ADMIN_TABS, AdminView } from "@/components/admin/admin-view";

export async function generateMetadata({ params }: PageProps<"/p/[slug]/admin">): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadProject(slug);
  // 관리자가 아니면 화면이 없는 것과 같으므로 제목도 내지 않는다
  return { title: data?.project.me.is_admin ? `관리 · ${data.project.name}` : "찾을 수 없음" };
}

const when = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "long",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// 프로젝트 관리 (관리자만): 이 프로젝트의 모든 할 일 · 작업 기록을 추가 · 수정 · 삭제. 팀원 관리는 팀원 화면에서 한다
export default async function ProjectAdminPage({ params, searchParams }: PageProps<"/p/[slug]/admin">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const { viewer, project, members, tasks, logs } = await requireProject(slug, pathWithQuery(`/p/${slug}/admin`, query));
  // 관리자가 아니면 없는 프로젝트와 똑같이 (관리 화면이 있는지도 알 수 없게)
  if (!project.me.is_admin) notFound();
  const projects = await loadProjects();

  const tab = ADMIN_TABS.find((t) => t.key === query.tab)?.key ?? "tasks";
  const logCount = new Map<number, number>();
  for (const l of logs) logCount.set(l.task_id, (logCount.get(l.task_id) ?? 0) + 1);

  const people: PersonOption[] = members.map((m) => ({ id: m.github_id, label: displayName(m), active: !m.left }));
  const rows: AdminTask[] = tasks.map((t) => ({
    id: t.id,
    no: t.no,
    title: t.title,
    assignee: t.assignee,
    status: t.status,
    due_date: t.due_date,
    logCount: logCount.get(t.id) ?? 0,
  }));
  const logRows: AdminLog[] = logs.map((l) => ({
    id: l.id,
    task_id: l.task_id,
    member: l.member,
    note: l.note,
    when: when.format(new Date(l.logged_at)),
  }));

  return (
    <AdminView
      viewer={viewer}
      slug={project.slug}
      name={project.name}
      projects={projects}
      tab={tab}
      rows={rows}
      logRows={logRows}
      people={people}
    />
  );
}
