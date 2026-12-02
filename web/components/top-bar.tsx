import Link from "next/link";
import type { ProjectRef, Viewer } from "@/lib/data";
import { signOut } from "@/app/actions";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu } from "@/components/user-menu";

type TopBarProps = {
  viewer: Viewer;
  /** 프로젝트 안에서만: 로고 옆에 이름을 보여 준다 */
  project?: ProjectRef;
  /** 내 프로젝트 목록 (프로젝트 전환기용, Task 8) */
  projects?: ProjectRef[];
};

// 모든 화면 공통 상단 바
export function TopBar({ viewer, project }: TopBarProps) {
  const me = viewer.kind === "member" ? viewer : undefined;
  const adminHref = project?.isAdmin ? `/p/${project.slug}/admin` : undefined;

  return (
    <header className="nav-material sticky top-0 z-20 border-b border-panel-line">
      <div className="mx-auto flex h-12 max-w-[1440px] items-center gap-3 px-4 sm:px-6">
        <Link href="/projects" className="flex shrink-0 items-center gap-2 text-[15px] font-semibold tracking-tight">
          <svg aria-hidden viewBox="0 0 16 16" width="16" height="16" className="text-accent">
            <rect x="1" y="1" width="6" height="6" rx="1" fill="currentColor" />
            <rect x="9" y="1" width="6" height="6" rx="1" fill="currentColor" opacity=".55" />
            <rect x="1" y="9" width="6" height="6" rx="1" fill="currentColor" opacity=".55" />
            <rect x="9" y="9" width="6" height="6" rx="1" fill="currentColor" opacity=".3" />
          </svg>
          dayLine
        </Link>
        {project && (
          <>
            <span aria-hidden className="-mx-1 text-text-3">
              /
            </span>
            <span title={project.name} className="min-w-0 max-w-[32ch] truncate text-[14px] font-medium">
              {project.name}
            </span>
          </>
        )}

        <nav aria-label="주요 메뉴" className="ml-auto flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
          {/* 좁은 화면에서는 관리자 · 내 정보 · 로그아웃을 이름 메뉴(UserMenu)로 모은다 */}
          {adminHref && (
            <Link href={adminHref} className={`btn-ghost h-8 min-h-8 px-2.5 ${me ? "hidden sm:inline-flex" : ""}`}>
              관리자
            </Link>
          )}
          <ThemeToggle />
          {viewer.kind === "guest" ? (
            <Link href="/login" className="btn-primary h-8 min-h-8">
              로그인
            </Link>
          ) : (
            <>
              {me ? (
                <Link
                  href="/settings"
                  aria-label={`내 정보: ${me.name}`}
                  className="hidden h-8 items-center gap-1.5 rounded px-2 text-[13px] text-text-2 hover:bg-panel-hover hover:text-text sm:flex"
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
              {me && <UserMenu name={me.name} adminHref={adminHref} />}
              <form action={signOut} className={me ? "hidden sm:block" : ""}>
                <button className="btn-ghost h-8 min-h-8 px-2.5 text-text-2">로그아웃</button>
              </form>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
