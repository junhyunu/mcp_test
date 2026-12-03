import type { Metadata } from "next";
import { headers } from "next/headers";
import { loadKeys, loadPendingDiscussions, loadProject, loadProjects } from "@/lib/data";
import { requireProject } from "@/lib/guard";
import { pathWithQuery } from "@/lib/next-path";
import { originFrom } from "@/lib/origin";
import { leaveBlock } from "@/lib/project-settings";
import { ProjectSettingsView } from "@/components/project-settings/project-settings-view";

export async function generateMetadata({ params }: PageProps<"/p/[slug]/settings">): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadProject(slug);
  return { title: data ? `설정 · ${data.project.name}` : "설정" };
}

// 프로젝트 설정: 프로젝트 정보(관리자만 수정) · Claude 연결 · 내 직군 · 위험 구역(나가기 · 관리자: 삭제)
export default async function ProjectSettingsPage({ params, searchParams }: PageProps<"/p/[slug]/settings">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const { viewer, project, members, tasks, logs } = await requireProject(slug, pathWithQuery(`/p/${slug}/settings`, query));
  const me = project.me;
  const [projects, keys, pending, h] = await Promise.all([loadProjects(), loadKeys(), loadPendingDiscussions(project.slug), headers()]);

  const origin = originFrom({
    origin: h.get("origin"),
    host: h.get("host"),
    forwardedHost: h.get("x-forwarded-host"),
    forwardedProto: h.get("x-forwarded-proto"),
  });

  return (
    <ProjectSettingsView
      viewer={viewer}
      project={{ slug: project.slug, name: project.name, description: project.description, isAdmin: me.is_admin, role: me.role }}
      projects={projects}
      pendingCount={pending.length}
      url={`${origin}/p/${project.slug}`}
      hasKey={keys.some((k) => !k.revoked_at)}
      block={leaveBlock(me, members)}
      counts={{ tasks: tasks.length, logs: logs.length, members: members.filter((m) => !m.left).length }}
    />
  );
}
