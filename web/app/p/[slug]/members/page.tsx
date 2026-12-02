import type { Metadata } from "next";
import { headers } from "next/headers";
import { loadAdminInvites, loadProject, loadProjects } from "@/lib/data";
import { requireProject } from "@/lib/guard";
import { pathWithQuery } from "@/lib/next-path";
import { originFrom } from "@/lib/origin";
import { relativeTime } from "@/lib/projects";
import { dateLabel, lastLogByMember } from "@/lib/members";
import { TopBar } from "@/components/top-bar";
import { MembersTable, type MemberRow } from "@/components/members/members-table";
import { InviteButton, InviteProvider, type LiveLink } from "@/components/members/invite-dialog";
import { LinkPanel, SentInvitesPanel } from "@/components/members/invite-panels";

export async function generateMetadata({ params }: PageProps<"/p/[slug]/members">): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadProject(slug);
  return { title: data ? `팀원 · ${data.project.name}` : "팀원" };
}

// 팀원 · 초대. 보기는 팀원 모두, 초대 · 링크 · 내보내기는 관리자만 (DB 도 따로 막는다)
export default async function MembersPage({ params, searchParams }: PageProps<"/p/[slug]/members">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const { viewer, project, members, logs } = await requireProject(slug, pathWithQuery(`/p/${slug}/members`, query));
  const me = project.me;
  const isAdmin = me.is_admin;
  const [projects, invites, h] = await Promise.all([
    loadProjects(),
    isAdmin ? loadAdminInvites(project.id) : Promise.resolve(null),
    headers(),
  ]);

  const now = new Date();
  const last = lastLogByMember(logs);
  const toRow = (m: (typeof members)[number]): MemberRow => {
    const at = last.get(m.github_id);
    return {
      id: m.github_id,
      name: m.name,
      role: m.role,
      isAdmin: m.is_admin,
      isMe: m.github_id === me.github_id,
      joined: dateLabel(m.joined_at, now),
      lastLog: at ? relativeTime(at, now) : null,
      left: m.left,
      removed: m.removed,
    };
  };
  // 나를 맨 위에, 그다음 관리자, 그다음 들어온 순
  const active = members
    .filter((m) => !m.left)
    .map(toRow)
    .sort((a, b) => Number(b.isMe) - Number(a.isMe) || Number(b.isAdmin) - Number(a.isAdmin));
  const former = members.filter((m) => m.left).map(toRow);

  // 초대 링크 주소는 이 요청이 들어온 사이트 주소로 만든다. 코드는 관리자 화면에만 실린다
  let link: LiveLink | null = null;
  if (invites?.link) {
    const origin = originFrom({
      origin: h.get("origin"),
      host: h.get("host"),
      forwardedHost: h.get("x-forwarded-host"),
      forwardedProto: h.get("x-forwarded-proto"),
    });
    link = { url: `${origin}/join/${invites.link.code}`, expiresAt: invites.link.expiresAt, uses: invites.link.uses };
  }

  return (
    <>
      <TopBar
        viewer={viewer}
        project={{ slug: project.slug, name: project.name, isAdmin }}
        projects={projects}
        section="members"
      />
      <InviteProvider slug={project.slug} link={link} now={now.toISOString()} defaultOpen={query.invite === "1"}
        canInvite={isAdmin}
      >
        <main className="mx-auto max-w-[1200px] px-4 pb-16 pt-4 sm:px-6 sm:pt-6">
          <header className="flex min-h-11 items-center gap-3">
            <h1 className="text-[20px] font-bold leading-7 tracking-[-0.015em]">
              팀원
              <span className="num ml-2 text-[14px] font-medium text-text-2">{active.length}</span>
            </h1>
            {isAdmin && (
              <InviteButton className="btn-primary ml-auto h-11 min-h-11 sm:h-10 sm:min-h-10">
                <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="shrink-0">
                  <path d="M8 3v10M3 8h10" />
                </svg>
                초대하기
              </InviteButton>
            )}
          </header>

          <MembersTable slug={project.slug} members={active} formerMembers={former} viewerIsAdmin={isAdmin} />

          {isAdmin && invites && (
            <div className="mt-2 grid grid-cols-1 gap-2 lg:grid-cols-2">
              <SentInvitesPanel
                slug={project.slug}
                invites={invites.invitations.map((i) => ({
                  id: i.id,
                  invitee: i.invitee,
                  kind: i.kind,
                  ago: relativeTime(i.createdAt, now),
                }))}
              />
              <LinkPanel slug={project.slug} link={link} now={now.toISOString()} />
            </div>
          )}
        </main>
      </InviteProvider>
    </>
  );
}
