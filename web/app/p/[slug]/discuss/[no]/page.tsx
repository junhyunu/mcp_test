import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadDiscussion, loadPendingDiscussions, loadProject, loadProjects } from "@/lib/data";
import { requireProject } from "@/lib/guard";
import { TopBar } from "@/components/top-bar";
import { discNo } from "@/components/discuss/bits";
import { DiscussionDetailView } from "@/components/discuss/discussion-detail";

/** 주소의 번호: 1 이상의 정수만 (앞의 0 · 기호 · 소수 · 아주 큰 수는 없음) */
function parseNo(raw: string): number | null {
  if (!/^[1-9]\d{0,9}$/.test(raw)) return null;
  const n = Number(raw);
  return n <= 2_147_483_647 ? n : null;
}

export async function generateMetadata({ params }: PageProps<"/p/[slug]/discuss/[no]">): Promise<Metadata> {
  const { slug, no: raw } = await params;
  const no = parseNo(raw);
  const data = await loadProject(slug);
  if (!data || no === null) return { title: "논의" };
  const d = await loadDiscussion(slug, no).catch(() => null);
  if (!d) return { title: `논의 · ${data.project.name}` };
  // 레이아웃 템플릿("%s · dayLine")을 거쳐: D4 배포 요일 정하기 — dayLine 팀 · dayLine
  return { title: `${discNo(d.no)} ${d.title} — ${data.project.name}` };
}

// 논의 자세히 보기: 내용 · 투표 · 댓글 · 결론
export default async function DiscussionPage({ params }: PageProps<"/p/[slug]/discuss/[no]">) {
  const { slug, no: raw } = await params;
  const { viewer, project, tasks } = await requireProject(slug, `/p/${slug}/discuss/${raw}`);
  const no = parseNo(raw);
  if (no === null) notFound();
  const [projects, pending, d] = await Promise.all([
    loadProjects(),
    loadPendingDiscussions(project.slug),
    loadDiscussion(project.slug, no),
  ]);
  if (!d) notFound();

  return (
    <>
      <TopBar
        viewer={viewer}
        project={{ slug: project.slug, name: project.name, isAdmin: project.me.is_admin }}
        projects={projects}
        section="discuss"
        pendingCount={pending.length}
      />
      <DiscussionDetailView
        slug={project.slug}
        d={d}
        me={{ member: project.me.github_id, name: project.me.name }}
        isAdmin={project.me.is_admin}
        tasks={[...tasks]
          .sort((a, b) => a.no - b.no)
          .map((t) => ({ no: t.no, title: t.title, done: t.status === "완료" }))}
        now={new Date()}
      />
    </>
  );
}
