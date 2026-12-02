import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { loadProject } from "@/lib/data";
import { requireProject } from "@/lib/guard";
import { manageHref, manageTab } from "@/lib/members";
import { pathWithQuery } from "@/lib/next-path";

export async function generateMetadata({ params }: PageProps<"/p/[slug]/admin">): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadProject(slug);
  // 관리자가 아니면 화면이 없는 것과 같으므로 제목도 내지 않는다
  return { title: data?.project.me.is_admin ? `관리 · ${data.project.name}` : "찾을 수 없음" };
}

// 옛 주소. 관리(할 일 · 작업 기록)는 이제 팀원 화면의 탭이다: /p/<slug>/members?tab=tasks|logs
// 관리자가 아니면 예전처럼 없는 화면 (관리 화면이 있는지도 알 수 없게)
export default async function ProjectAdminPage({ params, searchParams }: PageProps<"/p/[slug]/admin">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const { project } = await requireProject(slug, pathWithQuery(`/p/${slug}/admin`, query));
  if (!project.me.is_admin) notFound();
  const tab = manageTab(query.tab, true);
  redirect(manageHref(project.slug, tab === "members" ? "tasks" : tab));
}
