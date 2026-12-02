import Link from "next/link";
import type { ProjectCard, Viewer } from "@/lib/data";
import { TopBar } from "@/components/top-bar";
import { LogsTable, TasksTable, type AdminLog, type AdminTask, type PersonOption } from "@/components/admin/admin-tables";

export const ADMIN_TABS = [
  { key: "tasks", label: "할 일" },
  { key: "logs", label: "작업 기록" },
] as const;
const TABS = ADMIN_TABS;

// 프로젝트 관리 화면 (데이터는 app/p/[slug]/admin/page.tsx 가 읽어 넘긴다. 관리자만 여기까지 온다)
export function AdminView({
  viewer,
  slug,
  name,
  projects,
  tab,
  rows,
  logRows,
  people,
}: {
  viewer: Extract<Viewer, { kind: "member" }>;
  slug: string;
  name: string;
  projects: ProjectCard[];
  tab: "tasks" | "logs";
  rows: AdminTask[];
  logRows: AdminLog[];
  people: PersonOption[];
}) {
  const count = { tasks: rows.length, logs: logRows.length };
  return (
    <>
      <TopBar
        viewer={viewer}
        project={{ slug, name, isAdmin: true }}
        projects={projects}
        section="admin"
      />
      <main className="mx-auto max-w-[1200px] px-4 pb-16 pt-4 sm:px-6 sm:pt-6">
        <header className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="text-[20px] font-bold leading-7 tracking-[-0.015em]">관리</h1>
          <p className="text-[13px] text-text-2 break-keep">
            이 프로젝트의 모든 할 일과 작업 기록을 고칠 수 있어요. 팀원 관리는{" "}
            <Link href={`/p/${slug}/members`} className="font-semibold text-accent underline-offset-2 hover:underline">
              팀원 화면
            </Link>
            에서 해요.
          </p>
        </header>

        <section aria-label="관리 표" className="panel mt-4">
          <nav aria-label="관리 항목" className="flex flex-wrap items-center gap-1 border-b border-panel-line bg-panel-head px-2 py-1.5">
            {TABS.map((t) => (
              <Link
                key={t.key}
                href={`/p/${slug}/admin?tab=${t.key}`}
                aria-current={tab === t.key ? "page" : undefined}
                className={`inline-flex h-11 items-center gap-1.5 rounded px-3 text-[13px] font-medium sm:h-10 ${
                  tab === t.key ? "bg-panel font-semibold text-text shadow-[inset_0_0_0_1px_var(--panel-line)]" : "text-text-2 hover:bg-panel-hover hover:text-text"
                }`}
              >
                {t.label}
                <span className="num text-[12px] text-text-2">{count[t.key].toLocaleString("ko-KR")}</span>
              </Link>
            ))}
            <p className="ml-auto hidden pr-2 text-[12px] text-text-2 md:block">
              {tab === "tasks" ? "직군은 담당자의 이 프로젝트 직군을 따라가요." : "맨 위 줄에 적으면 새로 추가돼요."}
            </p>
          </nav>
          {tab === "tasks" ? (
            <TasksTable slug={slug} tasks={rows} people={people} />
          ) : (
            <LogsTable slug={slug} logs={logRows} tasks={rows} people={people} />
          )}
        </section>
      </main>
    </>
  );
}
