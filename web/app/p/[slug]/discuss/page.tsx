import type { Metadata } from "next";
import { loadDiscussions, loadPendingDiscussions, loadProject, loadProjects } from "@/lib/data";
import { requireProject } from "@/lib/guard";
import { pathWithQuery } from "@/lib/next-path";
import { TopBar } from "@/components/top-bar";
import { DiscussionList, discussTab } from "@/components/discuss/discussion-list";

export async function generateMetadata({ params }: PageProps<"/p/[slug]/discuss">): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadProject(slug);
  return { title: data ? `논의 · ${data.project.name}` : "논의" };
}

// 논의 목록: 진행 중 · 결정됨 · 전체 탭 (?tab=open|done|all, 기본 진행 중)
export default async function DiscussPage({ params, searchParams }: PageProps<"/p/[slug]/discuss">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const { viewer, project } = await requireProject(slug, pathWithQuery(`/p/${slug}/discuss`, query));
  const [projects, pending, rows] = await Promise.all([
    loadProjects(),
    loadPendingDiscussions(project.slug),
    loadDiscussions(project.slug),
  ]);

  return (
    <>
      <TopBar
        viewer={viewer}
        project={{ slug: project.slug, name: project.name, isAdmin: project.me.is_admin }}
        projects={projects}
        section="discuss"
        pendingCount={pending.length}
      />
      <DiscussionList slug={project.slug} rows={rows} tab={discussTab(query.tab)} now={new Date()} />
    </>
  );
}
