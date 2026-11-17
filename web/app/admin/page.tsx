import Link from "next/link";
import { redirect } from "next/navigation";
import { loadDashboard } from "@/lib/data";
import { TopBar } from "@/components/top-bar";
import { LogsTable, MembersTable, TasksTable } from "@/components/admin/admin-tables";

const TABS = [
  { key: "members", label: "팀원" },
  { key: "tasks", label: "할 일" },
  { key: "logs", label: "작업 기록" },
] as const;

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { members, tasks, logs, viewer } = await loadDashboard();
  if (viewer.kind !== "member" || !viewer.admin) redirect("/");
  const me = members.find((m) => m.github_id === viewer.member);

  const { tab: raw } = await searchParams;
  const tab = TABS.find((t) => t.key === raw)?.key ?? "members";
  const count = { members: members.length, tasks: tasks.length, logs: logs.length };

  const kpis = [
    ["팀원", members.filter((m) => !m.left).length],
    ["탈퇴", members.filter((m) => m.left).length],
    ["할 일", tasks.length],
    ["작업 기록", logs.length],
    ["누적 시간", `${Math.round(logs.reduce((s, l) => s + l.hours, 0) * 10) / 10}h`],
  ] as const;

  return (
    <>
      <TopBar viewer={viewer} me={me} />
      <main className="mx-auto max-w-[1440px] px-4 pb-16 pt-5 sm:px-6">
        <header className="mb-4">
          <h1 className="text-[22px] font-semibold tracking-tight">관리자</h1>
          <p className="text-[13px] text-text-2">모든 팀원의 정보 · 할 일 · 작업 기록을 추가 · 수정 · 삭제합니다. 관리자 지정은 Supabase 대시보드에서 합니다.</p>
        </header>

        <dl className="panel mb-2 grid grid-cols-2 sm:grid-cols-5">
          {kpis.map(([k, v], i) => (
            <div key={k} className={`px-4 py-3 ${i ? "sm:border-l sm:border-panel-line" : ""}`}>
              <dd className="kpi text-[24px] leading-7">{v}</dd>
              <dt className="text-[12px] text-text-2">{k}</dt>
            </div>
          ))}
        </dl>

        <section className="panel overflow-hidden" aria-label="관리 표">
          <nav aria-label="관리 항목" className="flex gap-1 border-b border-panel-line px-2 py-2">
            {TABS.map((t) => (
              <Link
                key={t.key}
                href={`/admin?tab=${t.key}`}
                aria-current={tab === t.key ? "page" : undefined}
                className={`h-8 rounded px-3 text-[13px] font-medium leading-8 ${
                  tab === t.key ? "bg-text text-panel" : "text-text-2 hover:bg-panel-hover hover:text-text"
                }`}
              >
                {t.label} <span className="num opacity-70">{count[t.key]}</span>
              </Link>
            ))}
            <p className="ml-auto self-center pr-2 text-[12px] text-text-2">
              {tab === "tasks" ? "직군은 담당자 직군을 자동으로 따릅니다." : "맨 위 줄에 입력하면 새로 추가됩니다."}
            </p>
          </nav>
          {tab === "members" && <MembersTable members={members} tasks={tasks} logs={logs} />}
          {tab === "tasks" && <TasksTable tasks={tasks} members={members} logs={logs} />}
          {tab === "logs" && <LogsTable logs={logs} tasks={tasks} members={members} />}
        </section>
      </main>
    </>
  );
}
