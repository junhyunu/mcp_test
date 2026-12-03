import type { ProjectCard, Viewer } from "@/lib/data";
import type { LeaveBlock } from "@/lib/project-settings";
import { TopBar } from "@/components/top-bar";
import { Panel } from "@/components/dash/panel";
import { ProjectInfoForm } from "@/components/project-settings/project-info-form";
import { MyRoleForm } from "@/components/project-settings/my-role-form";
import { ClaudeConnect } from "@/components/project-settings/claude-connect";
import { DangerZone } from "@/components/project-settings/danger-zone";

// 프로젝트 설정 화면 (데이터는 app/p/[slug]/settings/page.tsx 가 읽어 넘긴다)
export function ProjectSettingsView({
  viewer,
  project,
  projects,
  pendingCount,
  url,
  hasKey,
  block,
  counts,
}: {
  viewer: Extract<Viewer, { kind: "member" }>;
  project: { slug: string; name: string; description: string | null; isAdmin: boolean; role: string };
  projects: ProjectCard[];
  /** 내가 아직 투표 안 한 논의 수 (상단 바 "논의" 숫자) */
  pendingCount: number;
  /** 이 프로젝트 대시보드의 전체 주소 */
  url: string;
  /** 폐기하지 않은 Claude 연결 키가 있는가 */
  hasKey: boolean;
  block: LeaveBlock;
  counts: { tasks: number; logs: number; members: number };
}) {
  return (
    <>
      <TopBar
        viewer={viewer}
        project={{ slug: project.slug, name: project.name, isAdmin: project.isAdmin }}
        projects={projects}
        section="settings"
        pendingCount={pendingCount}
      />
      <main className="mx-auto max-w-[1040px] px-4 pb-16 pt-4 sm:px-6 sm:pt-6">
        <header className="flex min-h-11 items-center">
          <h1 className="text-[20px] font-bold leading-7 tracking-[-0.015em]">프로젝트 설정</h1>
        </header>

        <div className="mt-4 grid grid-cols-1 items-start gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
          <div className="flex min-w-0 flex-col gap-2">
            <Panel id="info" label="프로젝트 정보" aside={project.isAdmin ? undefined : <span>보기 전용</span>}>
              <ProjectInfoForm
                slug={project.slug}
                url={url}
                name={project.name}
                description={project.description}
                canEdit={project.isAdmin}
              />
            </Panel>
            <Panel id="my-role" label="내 직군">
              <MyRoleForm slug={project.slug} role={project.role} />
            </Panel>
          </div>
          <Panel id="claude" label="Claude 연결">
            <ClaudeConnect slug={project.slug} hasKey={hasKey} />
          </Panel>

          <DangerZone slug={project.slug} name={project.name} isAdmin={project.isAdmin} block={block} counts={counts} />
        </div>
      </main>
    </>
  );
}
