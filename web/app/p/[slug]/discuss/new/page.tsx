import type { Metadata } from "next";
import { kstDate, loadPendingDiscussions, loadProject, loadProjects } from "@/lib/data";
import { requireProject } from "@/lib/guard";
import { TopBar } from "@/components/top-bar";
import { NewDiscussionView } from "@/components/discuss/new-discussion";

export async function generateMetadata({ params }: PageProps<"/p/[slug]/discuss/new">): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadProject(slug);
  return { title: data ? `논의 올리기 · ${data.project.name}` : "논의 올리기" };
}

// 논의 올리기
export default async function NewDiscussionPage({ params }: PageProps<"/p/[slug]/discuss/new">) {
  const { slug } = await params;
  const { viewer, project, tasks } = await requireProject(slug, `/p/${slug}/discuss/new`);
  const [projects, pending] = await Promise.all([loadProjects(), loadPendingDiscussions(project.slug)]);

  return (
    <>
      <TopBar
        viewer={viewer}
        project={{ slug: project.slug, name: project.name, isAdmin: project.me.is_admin }}
        projects={projects}
        section="discuss"
        pendingCount={pending.length}
      />
      <NewDiscussionView
        slug={project.slug}
        today={kstDate(new Date())}
        tasks={[...tasks]
          .sort((a, b) => a.no - b.no)
          .map((t) => ({ no: t.no, title: t.title, done: t.status === "완료" }))}
      />
    </>
  );
}
