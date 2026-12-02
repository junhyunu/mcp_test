import Link from "next/link";
import type { ProjectCard, Viewer } from "@/lib/data";
import { TopBar } from "@/components/top-bar";
import { Panel } from "@/components/dash/panel";
import { MyInfoForm } from "@/components/settings/my-info-form";

const Chevron = () => (
  <svg aria-hidden viewBox="0 0 8 14" width="7" height="12" className="shrink-0 text-text-2">
    <path d="m1 1 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// 내 계정 화면 (데이터는 app/settings/page.tsx 가 읽어 넘긴다)
export function SettingsView({ viewer, projects }: { viewer: Extract<Viewer, { kind: "member" }>; projects: ProjectCard[] }) {
  // 내 프로젝트들의 남은 내 할 일 (my_projects 의 my_open 합. 완료한 내 할 일 수는 이 목록에 없다)
  const myOpen = projects.reduce((n, p) => n + p.myOpen, 0);

  return (
    <>
      <TopBar viewer={viewer} />
      <main className="mx-auto max-w-[960px] px-4 pb-16 pt-4 sm:px-6 sm:pt-6">
        <header className="mb-4 flex min-h-11 flex-col justify-center">
          <h1 className="text-[20px] font-bold leading-7 tracking-[-0.015em]">내 정보</h1>
          <p className="truncate text-[13px] text-text-2" title={viewer.email}>
            {viewer.email}
          </p>
        </header>

        <div className="grid grid-cols-1 items-start gap-2 md:grid-cols-[minmax(0,1fr)_340px]">
          <Panel id="info" label="프로필">
            <MyInfoForm me={{ github_id: viewer.member, name: viewer.name, role: viewer.role }} />
          </Panel>

          <div className="flex min-w-0 flex-col gap-2">
            <Panel id="activity" label="내 활동">
              <dl className="grid grid-cols-2">
                <div className="flex flex-col-reverse px-4 py-3">
                  <dt className="text-[12px] text-text-2">내 프로젝트</dt>
                  <dd className="kpi text-[24px] leading-7">{projects.length}</dd>
                </div>
                <div className="border-l border-line-3 flex flex-col-reverse px-4 py-3">
                  <dt className="text-[12px] text-text-2">남은 내 할 일</dt>
                  <dd className="kpi text-[24px] leading-7">{myOpen.toLocaleString("ko-KR")}</dd>
                </div>
              </dl>
              {projects.length === 0 ? (
                <p className="border-t border-line-2 px-4 py-3 text-[13px] text-text-2 break-keep">
                  아직 참여한 프로젝트가 없어요.{" "}
                  <Link href="/projects?new=1" className="font-semibold text-accent underline-offset-2 hover:underline">
                    프로젝트 만들기
                  </Link>
                </p>
              ) : (
                <Link href="/projects" className="row-hover flex min-h-11 items-center justify-between gap-3 border-t border-line-2 px-4 text-[13px] font-semibold text-accent">
                  내 프로젝트 보기
                  <Chevron />
                </Link>
              )}
            </Panel>

            <Link href="/settings/keys" className="panel row-hover flex min-h-11 items-center justify-between gap-3 px-4 py-3">
              <span>
                <span className="block text-[14px] font-semibold">Claude 연결 키</span>
                <span className="text-[12px] text-text-2">키 하나로 내 모든 프로젝트에 기록해요</span>
              </span>
              <Chevron />
            </Link>

            <p className="px-1 text-[12px] text-text-2 break-keep">
              프로젝트에서 나가거나 그 프로젝트의 내 직군을 바꾸려면 각 프로젝트의 설정으로 가세요.
            </p>
          </div>
        </div>
      </main>
    </>
  );
}
