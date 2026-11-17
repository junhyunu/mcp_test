import Link from "next/link";
import type { Member, Viewer } from "@/lib/data";
import { signOut } from "@/app/actions";
import { ThemeToggle } from "@/components/theme-toggle";

// 모든 화면 공통 상단 바
export function TopBar({ viewer, me }: { viewer: Viewer; me?: Member }) {
  const isAdmin = viewer.kind === "member" && viewer.admin;

  return (
    <header className="nav-material sticky top-0 z-20 border-b border-panel-line">
      <div className="mx-auto flex h-12 max-w-[1440px] items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
          <svg aria-hidden viewBox="0 0 16 16" width="16" height="16" className="text-accent">
            <rect x="1" y="1" width="6" height="6" rx="1" fill="currentColor" />
            <rect x="9" y="1" width="6" height="6" rx="1" fill="currentColor" opacity=".55" />
            <rect x="1" y="9" width="6" height="6" rx="1" fill="currentColor" opacity=".55" />
            <rect x="9" y="9" width="6" height="6" rx="1" fill="currentColor" opacity=".3" />
          </svg>
          spaceLog
        </Link>

        <nav aria-label="주요 메뉴" className="ml-auto flex items-center gap-2">
          {isAdmin && (
            <Link href="/admin" className="btn-ghost h-8 min-h-8 px-2.5">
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
              <Link
                href="/settings"
                className="hidden h-8 items-center rounded px-2 text-[13px] text-text-2 hover:bg-panel-hover hover:text-text sm:flex"
              >
                {me ? me.name : viewer.email}
              </Link>
              <form action={signOut}>
                <button className="btn-ghost h-8 min-h-8 px-2.5 text-text-2">로그아웃</button>
              </form>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
