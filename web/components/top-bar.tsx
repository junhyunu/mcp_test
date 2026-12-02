import Link from "next/link";
import type { ProjectRef, Viewer } from "@/lib/data";
import { signOut } from "@/app/actions";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu, type MenuLink } from "@/components/user-menu";
import { ProjectSwitcher, type SwitcherProject } from "@/components/project-switcher";

type Section = "members" | "settings" | "admin";

type TopBarProps = {
  viewer: Viewer;
  /** 프로젝트 안에서만: 로고 옆에 프로젝트 전환기가 붙는다 */
  project?: ProjectRef;
  /** 내 프로젝트 목록 (전환기 메뉴). ProjectCard 를 그대로 넘기면 "내 할 일 N" 도 보인다 */
  projects?: SwitcherProject[];
  /** 프로젝트 안 지금 보는 화면 (그 링크를 진하게) */
  section?: Section;
  /** 로그인 화면 자신: 로그인 버튼을 숨긴다 */
  hideLogin?: boolean;
};

// 모든 화면 공통 상단 바
export function TopBar({ viewer, project, projects = [], section, hideLogin = false }: TopBarProps) {
  const me = viewer.kind === "member" ? viewer : undefined;

  // 프로젝트 안 링크: 팀원 · 설정 · (관리자) 관리. 좁은 화면에서는 이름 메뉴 안으로
  const projectLinks: (MenuLink & { key: Section })[] = project
    ? [
        { key: "members", href: `/p/${project.slug}/members`, label: "팀원" },
        { key: "settings", href: `/p/${project.slug}/settings`, label: "설정" },
        ...(project.isAdmin ? [{ key: "admin" as const, href: `/p/${project.slug}/admin`, label: "관리" }] : []),
      ]
    : [];

  return (
    <header className="nav-material sticky top-0 z-20 border-b border-panel-line">
      {/* 56px: 누르는 것이 PC 40px · 휴대폰 44px 이라 위아래 여백을 둔다 */}
      <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-1 pr-2 sm:gap-3 sm:px-6">
        {/* 로고: 로그인 전이면 첫 화면(랜딩), 로그인했으면 내 프로젝트 */}
        <Link
          href={viewer.kind === "guest" ? "/" : "/projects"}
          aria-label={project ? "dayLine 내 프로젝트" : viewer.kind === "guest" ? "dayLine 홈" : undefined}
          /* 휴대폰: 누르는 자리 44×44 (오른쪽 여백은 음수 여백으로 상쇄해 간격은 그대로) */
          className={`flex h-11 shrink-0 items-center gap-2 rounded pl-3 text-[15px] font-semibold tracking-tight sm:h-10 sm:pl-0 ${
            project ? "max-sm:-mr-[14px] max-sm:pr-[14px]" : ""
          }`}
        >
          <svg aria-hidden viewBox="0 0 16 16" className={`size-4 text-accent ${project ? "max-sm:size-[18px]" : ""}`}>
            <rect x="1" y="1" width="6" height="6" rx="1" fill="currentColor" />
            <rect x="9" y="1" width="6" height="6" rx="1" fill="currentColor" opacity=".55" />
            <rect x="1" y="9" width="6" height="6" rx="1" fill="currentColor" opacity=".55" />
            <rect x="9" y="9" width="6" height="6" rx="1" fill="currentColor" opacity=".3" />
          </svg>
          {/* 프로젝트 안 휴대폰 화면: 글자는 숨기고 네모 표시만 (전환기에 자리를 준다) */}
          <span className={project ? "max-sm:sr-only" : ""}>dayLine</span>
        </Link>
        {project && (
          <>
            {/* 로고 ↔ 구분선 ↔ 프로젝트 이름 간격이 같다 (PC 14px · 휴대폰 10px) */}
            <span aria-hidden className="mx-1.5 h-[18px] w-px shrink-0 bg-panel-line sm:mx-0.5 sm:h-4" />
            <ProjectSwitcher current={project} projects={projects} />
          </>
        )}

        <nav aria-label="주요 메뉴" className="ml-auto flex shrink-0 items-center gap-0 pl-1 sm:gap-1.5">
          {projectLinks.length > 0 && me && (
            <div className="hidden items-center gap-1 sm:flex">
              {projectLinks.map((l) =>
                l.key === "admin" ? (
                  <Link
                    key={l.key}
                    href={l.href}
                    aria-current={section === l.key ? "page" : undefined}
                    className="btn-ghost h-10 min-h-10 px-3"
                  >
                    {l.label}
                  </Link>
                ) : (
                  <Link
                    key={l.key}
                    href={l.href}
                    aria-current={section === l.key ? "page" : undefined}
                    className={`inline-flex h-10 items-center rounded px-2.5 text-[13px] hover:bg-panel-hover hover:text-text ${
                      section === l.key ? "font-semibold text-text" : "text-text-2"
                    }`}
                  >
                    {l.label}
                  </Link>
                ),
              )}
            </div>
          )}
          <ThemeToggle />
          {viewer.kind === "guest" ? (
            !hideLogin && (
              <Link href="/login" className="btn-primary h-11 min-h-11 sm:h-10 sm:min-h-10">
                로그인
              </Link>
            )
          ) : (
            <>
              {me ? (
                <Link
                  href="/settings"
                  aria-label={`내 정보: ${me.name}`}
                  className="hidden h-10 max-w-[16ch] items-center gap-1.5 rounded px-2 text-[13px] text-text-2 hover:bg-panel-hover hover:text-text sm:flex"
                >
                  <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" className="shrink-0">
                    <circle cx="8" cy="5.5" r="2.75" />
                    <path d="M2.75 14c.6-2.6 2.7-4 5.25-4s4.65 1.4 5.25 4" strokeLinecap="round" />
                  </svg>
                  <span className="truncate">{me.name}</span>
                </Link>
              ) : (
                <span className="hidden max-w-[24ch] truncate px-2 text-[13px] text-text-2 sm:block">{viewer.email}</span>
              )}
              {me && <UserMenu name={me.name} links={projectLinks} />}
              <form action={signOut} className={me ? "hidden sm:block" : ""}>
                <button className="btn-ghost h-11 min-h-11 px-2.5 text-text-2 sm:h-10 sm:min-h-10">로그아웃</button>
              </form>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
