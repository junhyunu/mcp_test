import type { Invitation, ProjectCard as Card, Viewer } from "@/lib/data";
import { relativeTime } from "@/lib/projects";
import { TopBar } from "@/components/top-bar";
import { ProjectCard } from "@/components/projects/project-card";
import { InvitationsPanel } from "@/components/projects/invitations-panel";
import { NewProjectButton, NewProjectProvider } from "@/components/projects/new-project-dialog";
import { DoneNotice } from "@/components/projects/done-notice";

// 내 프로젝트 화면 (데이터는 app/projects/page.tsx 가 읽어 넘긴다)
export function ProjectsView({
  viewer,
  projects,
  invitations,
  openNew,
  notice = null,
  now,
}: {
  viewer: Extract<Viewer, { kind: "member" }>;
  projects: Card[];
  invitations: Invitation[];
  /** /projects?new=1: 프로젝트 추가 창을 연 채로 */
  openNew: boolean;
  /** 프로젝트 나가기 · 삭제 뒤 한 번 보여 줄 알림 (정해 둔 문구만) */
  notice?: string | null;
  now: Date;
}) {
  const empty = projects.length === 0;

  return (
    <>
      <TopBar viewer={viewer} />
      <NewProjectProvider defaultOpen={openNew} defaultRole={viewer.role}>
        <main className="mx-auto max-w-[1200px] px-4 pb-16 pt-4 sm:px-6 sm:pt-6">
          <header className="flex min-h-11 items-center gap-3">
            <h1 className="text-[20px] font-bold leading-7 tracking-[-0.015em]">
              내 프로젝트
              {!empty && <span className="num ml-2 text-[14px] font-medium text-text-2">{projects.length}</span>}
            </h1>
            {/* 0개일 때는 숨긴다 (같은 버튼이 가운데 안내에 있다) */}
            {!empty && (
              <NewProjectButton className="btn-primary ml-auto h-11 min-h-11 sm:h-10 sm:min-h-10">
                <PlusIcon />
                프로젝트 추가
              </NewProjectButton>
            )}
          </header>

          {notice && <DoneNotice text={notice} />}

          <InvitationsPanel
            defaultRole={viewer.role}
            invitations={invitations.map((i) => ({
              id: i.id,
              projectName: i.projectName,
              invitedBy: i.invitedBy,
              memberCount: i.memberCount,
              ago: relativeTime(i.createdAt, now),
            }))}
          />

          {empty ? (
            <EmptyState />
          ) : (
            <ul aria-label="내 프로젝트" className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {projects.map((p) => (
                <li key={p.slug} className="flex min-w-0 [&>a]:w-full">
                  <ProjectCard project={p} now={now} />
                </li>
              ))}
              <li className="flex min-w-0">
                <NewProjectButton className="flex min-h-16 w-full flex-row items-center justify-center gap-2.5 rounded-md border border-dashed border-panel-line text-[13px] font-semibold text-text-2 transition-colors duration-150 ease-out hover:border-accent hover:bg-[color-mix(in_srgb,var(--accent)_4%,transparent)] hover:text-accent sm:min-h-[168px] sm:flex-col sm:gap-1.5">
                  <span aria-hidden className="grid size-8 place-items-center rounded-full bg-fill text-[18px] font-normal leading-none">
                    +
                  </span>
                  프로젝트 추가
                </NewProjectButton>
              </li>
            </ul>
          )}
        </main>
      </NewProjectProvider>
    </>
  );
}

function PlusIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="shrink-0">
      <path d="M8 3v10M3 8h10" />
    </svg>
  );
}

// 프로젝트 0개: 카드 대신 가운데 안내 한 덩어리
function EmptyState() {
  return (
    <section aria-labelledby="empty-title" className="flex flex-col items-center break-keep px-6 pb-[72px] pt-14 text-center">
      <div aria-hidden className="relative mb-6 h-[104px] w-[168px]">
        <span className="absolute left-0 top-0 h-20 w-32 rounded-md border border-panel-line bg-panel opacity-45">
          <Lines />
        </span>
        <span className="absolute left-5 top-3 h-20 w-32 rounded-md border border-panel-line bg-panel opacity-75">
          <Lines />
        </span>
        <span className="absolute left-10 top-6 grid h-20 w-32 place-items-center rounded-md border border-dashed border-accent bg-panel text-[24px] font-light text-accent">
          +
        </span>
      </div>
      <h2 id="empty-title" className="text-[20px] font-bold leading-7 tracking-[-0.015em]">
        아직 프로젝트가 없어요
      </h2>
      <p className="mt-1.5 max-w-[36ch] text-balance text-text-2">프로젝트를 만들면 팀의 할 일과 작업 기록을 따로 모아 볼 수 있어요.</p>
      <NewProjectButton className="btn-primary mt-5 h-11 min-h-11 px-5 text-[14px]">프로젝트 만들기</NewProjectButton>
      <p className="mt-4 text-[13px] text-text-2">초대 링크를 받았다면 그 링크를 열어 주세요.</p>
    </section>
  );
}

function Lines() {
  return (
    <>
      <i className="absolute left-3 right-10 top-3.5 block h-1.5 rounded-sm bg-fill" />
      <i className="absolute left-3 right-10 top-[30px] block h-1.5 rounded-sm bg-fill" />
    </>
  );
}
