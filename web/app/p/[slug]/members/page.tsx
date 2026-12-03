import type { Metadata } from "next";
import { headers } from "next/headers";
import { loadAdminInvites, loadPendingDiscussions, loadProject, loadProjects } from "@/lib/data";
import { requireProject } from "@/lib/guard";
import { pathWithQuery } from "@/lib/next-path";
import { originFrom } from "@/lib/origin";
import { relativeTime } from "@/lib/projects";
import { dateLabel, lastLogByMember, manageTab } from "@/lib/members";
import { displayName } from "@/lib/ui";
import { TopBar } from "@/components/top-bar";
import { LogsTable, TasksTable, type AdminLog, type AdminTask, type PersonOption } from "@/components/admin/admin-tables";
import { ManageTabs } from "@/components/members/manage-tabs";
import { MembersTable, type MemberRow } from "@/components/members/members-table";
import { InviteButton, InviteProvider, type LiveLink } from "@/components/members/invite-dialog";
import { LinkPanel, SentInvitesPanel } from "@/components/members/invite-panels";

export async function generateMetadata({ params }: PageProps<"/p/[slug]/members">): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadProject(slug);
  if (!data) return { title: "팀원" };
  return { title: `${data.project.me.is_admin ? "관리" : "팀원"} · ${data.project.name}` };
}

const when = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "long",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// 팀원 · 초대. 보기는 팀원 모두, 초대 · 링크 · 내보내기는 관리자만 (DB 도 따로 막는다).
// 관리자에게는 "관리" 화면: 팀원 · 할 일 · 작업 기록 탭 (?tab=). 할 일 · 작업 기록 표는 관리자에게만 만든다
export default async function MembersPage({ params, searchParams }: PageProps<"/p/[slug]/members">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const { viewer, project, members, tasks, logs } = await requireProject(slug, pathWithQuery(`/p/${slug}/members`, query));
  const me = project.me;
  const isAdmin = me.is_admin;
  // 모르는 값 · 관리자가 아닌 사람의 tasks/logs 는 팀원 탭. 초대 창(?invite=1)은 팀원 탭에서
  const tab = manageTab(query.tab, isAdmin, query.invite === "1");
  const [projects, pending, invites, h] = await Promise.all([
    loadProjects(),
    loadPendingDiscussions(project.slug),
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

  // 관리 표 (관리자만): 할 일 · 작업 기록
  let admin: { rows: AdminTask[]; logRows: AdminLog[]; people: PersonOption[] } | null = null;
  if (isAdmin) {
    const logCount = new Map<number, number>();
    for (const l of logs) logCount.set(l.task_id, (logCount.get(l.task_id) ?? 0) + 1);
    admin = {
      people: members.map((m) => ({ id: m.github_id, label: displayName(m), active: !m.left })),
      rows: tasks.map((t) => ({
        id: t.id,
        no: t.no,
        title: t.title,
        assignee: t.assignee,
        status: t.status,
        due_date: t.due_date,
        logCount: logCount.get(t.id) ?? 0,
      })),
      logRows: logs.map((l) => ({
        id: l.id,
        task_id: l.task_id,
        member: l.member,
        note: l.note,
        when: when.format(new Date(l.logged_at)),
      })),
    };
  }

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

  const membersPanel = (
    <>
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
    </>
  );

  return (
    <>
      <TopBar
        viewer={viewer}
        project={{ slug: project.slug, name: project.name, isAdmin }}
        projects={projects}
        section="members"
        pendingCount={pending.length}
      />
      <InviteProvider slug={project.slug} link={link} now={now.toISOString()} defaultOpen={query.invite === "1"}
        canInvite={isAdmin}
      >
        <main className="mx-auto max-w-[1200px] px-4 pb-16 pt-4 sm:px-6 sm:pt-6">
          <header className="flex min-h-11 items-center gap-3">
            <h1 className="text-[20px] font-bold leading-7 tracking-[-0.015em]">
              {admin ? (
                "관리"
              ) : (
                <>
                  팀원
                  <span className="num ml-2 text-[14px] font-medium text-text-2">{active.length}</span>
                </>
              )}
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

          {admin ? (
            <ManageTabs
              tab={tab}
              counts={{ members: active.length, tasks: admin.rows.length, logs: admin.logRows.length }}
              panels={{
                members: membersPanel,
                tasks: (
                  <AdminPanel label="할 일 표" hint="직군은 담당자의 이 프로젝트 직군을 따라가요.">
                    <TasksTable slug={project.slug} tasks={admin.rows} people={admin.people} />
                  </AdminPanel>
                ),
                logs: (
                  <AdminPanel label="작업 기록 표" hint="맨 위 줄에 적으면 새로 추가돼요.">
                    <LogsTable slug={project.slug} logs={admin.logRows} tasks={admin.rows} people={admin.people} />
                  </AdminPanel>
                ),
              }}
            />
          ) : (
            membersPanel
          )}
        </main>
      </InviteProvider>
    </>
  );
}

/** 할 일 · 작업 기록 표 틀: 위에 짧은 도움말 한 줄 */
function AdminPanel({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <section aria-label={label} className="panel mt-4">
      <p className="flex min-h-10 items-center border-b border-panel-line bg-panel-head px-3 py-2 text-[12px] text-text-2 break-keep">{hint}</p>
      {children}
    </section>
  );
}
