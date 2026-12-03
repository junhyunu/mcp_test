import Link from "next/link";
import type { ProjectRef, Viewer } from "@/lib/data";
import { signOut } from "@/app/actions";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu, type MenuLink } from "@/components/user-menu";
import { ProjectSwitcher, type SwitcherProject } from "@/components/project-switcher";

type Section = "discuss" | "members" | "settings";

type TopBarProps = {
  viewer: Viewer;
  /** 프로젝트 안에서만: 로고 옆에 프로젝트 전환기가 붙는다 */
  project?: ProjectRef;
  /** 내 프로젝트 목록 (전환기 메뉴). ProjectCard 를 그대로 넘기면 "내 할 일 N" 도 보인다 */
  projects?: SwitcherProject[];
  /** 프로젝트 안 지금 보는 화면 (그 링크를 진하게) */
  section?: Section;
  /** 프로젝트 안에서만: 내가 아직 투표 안 한 논의 수 ("논의" 옆 숫자) */
  pendingCount?: number;
  /** 로그인 화면 자신: 로그인 버튼을 숨긴다 */
  hideLogin?: boolean;
};

// 상단 바 글자 링크 (논의 · 설정 · 관리): 테두리 없이 글자만, 지금 화면은 진하게 + 옅은 바탕.
// 누르는 자리 휴대폰 44px · PC 40px
const linkClass = (current: boolean) =>
  `inline-flex h-11 shrink-0 items-center gap-1.5 rounded px-2.5 text-[13px] hover:bg-panel-hover hover:text-text sm:h-10 ${
    current ? "bg-panel-hover font-semibold text-text" : "text-text-2"
  }`;

// 모든 화면 공통 상단 바
// PC 프로젝트 안: 논의 · 설정 · 관리(팀원) · 이름 메뉴 · 모드. 휴대폰: 논의 · 이름 메뉴(설정 · 관리 포함) · 모드
// 프로젝트 밖: 이름 메뉴(또는 로그인) · 모드
export function TopBar({ viewer, project, projects = [], section, pendingCount = 0, hideLogin = false }: TopBarProps) {
  const me = viewer.kind === "member" ? viewer : undefined;

  // 프로젝트 안 링크: 설정, 그리고 관리자는 관리(팀원 · 할 일 · 작업 기록 탭), 아니면 팀원 — 같은 화면이다.
  // 좁은 화면에서는 이름 메뉴 안으로
  const projectLinks: (MenuLink & { key: Section })[] = project
    ? [
        { key: "settings", href: `/p/${project.slug}/settings`, label: "설정" },
        { key: "members", href: `/p/${project.slug}/members`, label: project.isAdmin ? "관리" : "팀원" },
      ]
    : [];
  const pending = Math.max(0, Math.floor(pendingCount));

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

        <nav aria-label="주요 메뉴" className="ml-auto flex shrink-0 items-center gap-0 pl-1 sm:gap-1">
          {project && me && (
            <>
              {/* 논의: 휴대폰에서도 상단 바에. 숫자는 서버가 그려 오므로 나중에 끼어들어 밀리지 않는다 (알림 영역으로 읽지 않는다) */}
              <Link
                href={`/p/${project.slug}/discuss`}
                aria-current={section === "discuss" ? "page" : undefined}
                aria-label={pending > 0 ? `논의, 투표 기다림 ${pending}개` : undefined}
                className={linkClass(section === "discuss")}
              >
                논의
                {pending > 0 && (
                  <span
                    aria-hidden
                    className="num inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent-bg px-[5px] text-[11px] font-bold leading-none text-white"
                  >
                    {pending > 99 ? "99+" : pending}
                  </span>
                )}
              </Link>
              <div className="hidden items-center gap-1 sm:flex">
                {projectLinks.map((l) => (
                  <Link key={l.key} href={l.href} aria-current={section === l.key ? "page" : undefined} className={linkClass(section === l.key)}>
                    {l.label}
                  </Link>
                ))}
              </div>
            </>
          )}
          {viewer.kind === "guest" ? (
            !hideLogin && (
              <Link href="/login" className="btn-primary h-11 min-h-11 sm:h-10 sm:min-h-10">
                로그인
              </Link>
            )
          ) : (
            <>
              {/* 이름 메뉴: 내 정보 · 로그아웃 (휴대폰은 프로젝트 링크도 이 안에) */}
              {me ? (
                <UserMenu name={me.name} links={projectLinks.map(({ href, label }) => ({ href, label }))} />
              ) : (
                <>
                  <span className="hidden max-w-[24ch] truncate px-2 text-[13px] text-text-2 sm:block">{viewer.email}</span>
                  <form action={signOut}>
                    <button className="btn-ghost h-11 min-h-11 px-2.5 text-text-2 sm:h-10 sm:min-h-10">로그아웃</button>
                  </form>
                </>
              )}
            </>
          )}
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
