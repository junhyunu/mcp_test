import { loadInvitations, loadProjects } from "@/lib/data";
import { requireMember } from "@/lib/guard";
import { pathWithQuery } from "@/lib/next-path";
import { doneNotice } from "@/lib/project-settings";
import { ProjectsView } from "@/components/projects/projects-view";

export const metadata = { title: "내 프로젝트" };

// 내 프로젝트: 받은 초대 · 프로젝트 카드(내가 가장 최근에 기록한 순) · 프로젝트 추가
export default async function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  const query = await searchParams;
  // 로그인 뒤 이 화면(쿼리 포함, 예: ?new=1)으로 돌아오게
  const viewer = await requireMember(pathWithQuery("/projects", query));
  const [projects, invitations] = await Promise.all([loadProjects(), loadInvitations()]);
  return <ProjectsView viewer={viewer} projects={projects} invitations={invitations} openNew={query.new === "1"} notice={doneNotice(query.done)} now={new Date()} />;
}
