import Link from "next/link";
import { redirect } from "next/navigation";
import { loadDashboard } from "@/lib/data";
import { Section } from "@/components/section";
import { LogsTable, MembersTable, TasksTable } from "@/components/admin/admin-tables";

const TABS = [
  { key: "members", label: "팀원" },
  { key: "tasks", label: "할 일" },
  { key: "logs", label: "작업 기록" },
] as const;

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { members, tasks, logs, viewer } = await loadDashboard();
  if (viewer.kind !== "member" || !viewer.admin) redirect("/");

  const { tab: raw } = await searchParams;
  const tab = TABS.find((t) => t.key === raw)?.key ?? "members";

  return (
    <main className="mx-auto max-w-5xl px-4 pb-24 pt-6 sm:px-6">
      <Link href="/" className="t-subhead text-blue">
        ‹ 팀 현황
      </Link>
      <h1 className="t-large-title mt-2 px-1">관리자</h1>
      <p className="t-subhead mt-1 px-1 text-label-2">
        모든 팀원의 정보 · 할 일 · 작업 기록을 추가 · 수정 · 삭제합니다.
      </p>

      <nav aria-label="관리 항목" className="mt-6 flex w-fit rounded-full bg-fill p-[3px]">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/admin?tab=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={`t-footnote rounded-full px-4 py-1.5 font-medium ${
              tab === t.key ? "bg-segment-thumb font-semibold shadow-[0_3px_8px_rgba(0,0,0,0.12)]" : ""
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <div className="mt-6">
        {tab === "members" && (
          <Section
            id="admin-members"
            title={`팀원 ${members.length}명`}
            footer="맨 위 줄에 입력하면 새로 추가됩니다. 계정 없이 만든 팀원은 그 사람이 같은 깃허브 아이디로 등록하면 연결됩니다. 관리자 지정은 Supabase 대시보드에서 합니다."
          >
            <MembersTable members={members} tasks={tasks} logs={logs} />
          </Section>
        )}
        {tab === "tasks" && (
          <Section id="admin-tasks" title={`할 일 ${tasks.length}개`} footer="직군은 담당자 직군을 자동으로 따릅니다.">
            <TasksTable tasks={tasks} members={members} logs={logs} />
          </Section>
        )}
        {tab === "logs" && (
          <Section id="admin-logs" title={`작업 기록 ${logs.length}개`}>
            <LogsTable logs={logs} tasks={tasks} members={members} />
          </Section>
        )}
      </div>
    </main>
  );
}
